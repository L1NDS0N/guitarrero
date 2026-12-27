package br.guitarrero;

import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.ShortBuffer;

/** Som de um arquivo pelos decodificadores do próprio Android (MP3, M4A, OGG, WAV, FLAC...). */
final class DeviceDecoder implements Studio.Decoder {
    private static final String FORMAT = "O aparelho não abriu este arquivo. Tente MP3, M4A, OGG ou WAV.";

    private Transcriber.Mono mono;
    @Override public Transcriber.Mono decode(File f, Library.Progress p) throws IOException, Transcriber.Refused { pcm(f, p, null); return mono; }
    /** to nulo: junta tudo em mono. */
    @Override public void pcm(File f, Library.Progress p, Studio.Pcm to) throws IOException, Transcriber.Refused {
        MediaExtractor in = new MediaExtractor();
        MediaCodec codec = null;
        try {
            in.setDataSource(f.getPath());
            MediaFormat fmt = null;
            for (int i = 0; i < in.getTrackCount() && fmt == null; i++)
                if (in.getTrackFormat(i).getString(MediaFormat.KEY_MIME).startsWith("audio/")) { fmt = in.getTrackFormat(i); in.selectTrack(i); }
            if (fmt == null) throw new Transcriber.Refused(FORMAT);
            long total = fmt.containsKey(MediaFormat.KEY_DURATION) ? fmt.getLong(MediaFormat.KEY_DURATION) : 0;
            int max = Studio.MAX_SECONDS * Transcriber.RATE, rate = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE), channels = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
            boolean floats = false, fed = false;
            if (to == null) mono = new Transcriber.Mono((int) Math.min(max, total * Transcriber.RATE / 1000000 + Transcriber.RATE), max);
            Studio.Pcm out = to != null ? to : mono::add;
            codec = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME));
            codec.configure(fmt, null, null, 0);
            codec.start();
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            short[] pcm = new short[8192];
            for (long idle = System.nanoTime(); ; ) {
                if (!fed) {
                    int i = codec.dequeueInputBuffer(5000);
                    if (i >= 0) {
                        int n = in.readSampleData(codec.getInputBuffer(i), 0);
                        fed = n < 0;
                        codec.queueInputBuffer(i, 0, Math.max(0, n), fed ? 0 : in.getSampleTime(), fed ? MediaCodec.BUFFER_FLAG_END_OF_STREAM : 0);
                        if (!fed) in.advance();
                    }
                }
                int o = codec.dequeueOutputBuffer(info, 5000);
                if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat g = codec.getOutputFormat();
                    rate = g.getInteger(MediaFormat.KEY_SAMPLE_RATE); channels = g.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    floats = g.containsKey("pcm-encoding") && g.getInteger("pcm-encoding") == 4;       // AudioFormat.ENCODING_PCM_FLOAT
                }
                if (o < 0) { if (System.nanoTime() - idle > 10_000_000_000L) throw new Transcriber.Refused(FORMAT); continue; }
                ByteBuffer b = codec.getOutputBuffer(o);
                b.position(info.offset);
                b.limit(info.offset + info.size);
                b.order(ByteOrder.nativeOrder());
                int n = info.size / (floats ? 4 : 2);
                if (pcm.length < n) pcm = new short[n];
                if (floats) for (int i = 0; i < n; i++) pcm[i] = (short) Math.max(-32768, Math.min(32767, b.getFloat() * 32767));
                else { ShortBuffer s = b.asShortBuffer(); s.get(pcm, 0, n); }
                out.add(pcm, n, channels, rate);
                idle = System.nanoTime();                   // quem recebe pode ter feito esperar
                codec.releaseOutputBuffer(o, false);
                if (total > 0 && !p.at(Math.min(1, (float) info.presentationTimeUs / total))) throw new Transcriber.Refused("cancelada");
                if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
            }
        } catch (IOException | RuntimeException e) {
            android.util.Log.w("Guitarrero", "decodificar: " + e);
            throw new Transcriber.Refused(FORMAT);
        } finally {
            if (codec != null) codec.release();
            in.release();
        }
    }
}
