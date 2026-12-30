package br.guitarrero;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.CRC32;

/** O disco de PS1 montado aqui, pela tela, é o mesmo que a web monta, byte a byte; parar, faltar espaço ou um som ruim não deixa nada para trás. */
final class DiscCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }

    /** Downloads de mentira. */
    static final class Folder implements Burn.Place {
        final File dir; private File half; private FileChannel ch;
        long free = 1L << 40; boolean full;
        Folder(File dir) { this.dir = dir; dir.mkdirs(); for (File f : dir.listFiles()) f.delete(); }
        public long free() { return free; }
        public FileChannel[] create(String name) throws IOException {
            half = new File(dir, name + ".parte");
            half.createNewFile();
            ch = new RandomAccessFile(full ? new File("/dev/full") : half, "rw").getChannel();
            return new FileChannel[] {ch, ch};
        }
        public String keep() throws IOException {
            must(!ch.isOpen(), "guardou com o arquivo aberto");
            File to = new File(dir, half.getName().replace(".parte", ""));
            Files.move(half.toPath(), to.toPath());
            return to.getName();
        }
        public void drop() { for (File f : dir.listFiles()) if (f.getName().endsWith(".parte")) f.delete(); }
    }
    /** O arquivo do teste já é som de 16 bits, estéreo, a 44,1 kHz. */
    static void pcm(File f, Library.Progress p, Studio.Pcm to) throws IOException, Transcriber.Refused {
        byte[] b = Files.readAllBytes(f.toPath());
        short[] s = new short[b.length / 2];
        java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(s);
        for (int i = 0; i < s.length; i += 4608) {
            int n = Math.min(4608, s.length - i);
            if (!p.at((float) i / s.length)) throw new Transcriber.Refused("cancelada");
            to.add(java.util.Arrays.copyOfRange(s, i, i + n), n, 2, 44100);
        }
    }

    static void all(File made) throws Exception {
        rate();
        crc();
        File dir = new File(Check.out, "disco"), cache = new File(Check.out, "cache");
        StudioCheck.copy(new File(made, "estudio"), dir);
        cache.mkdirs();
        Files.copy(new File(made, "letra-meu-disco2.lrc").toPath(), new File(cache, "letra-meu-disco2.lrc").toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        Folder to = new Folder(new File(Check.out, "disco-saida"));
        Files.write(new File(to.dir, "velho.zip.parte").toPath(), new byte[9]);
        Map<String, String> prefs = new HashMap<>();
        final Check.Phone p;
        Check.place = to;
        try { p = Check.phone(dir, prefs); } finally { Check.place = null; }
        for (int i = 0; i < 200 && to.dir.list().length > 0; i++) Thread.sleep(5);
        must(to.dir.list().length == 0, "a sobra de outra vez ficou");
        p.step(16);
        Check.plank(p, 1);                           // Minhas músicas
        p.shot("disco-estudio");
        p.typed = "Forró da Vó: São João";
        ps1(p);                                     // Baixar para PS1
        must(p.g.disc.open && p.g.disc.mine() == 3, "abrir o cartão, sem a que não tem notas no Fácil: " + p.g.disc.mine());
        p.tap(550, 10 + 72);                                // Nome
        p.tap(250, 10 + 72 + 3 * 37);                       // e mais uma, do jogo
        p.shot("disco");

        // espaço: avisa antes, e o botão não aparece
        to.free = 1000000;
        p.tap(673, 10 + 27); ps1(p);
        p.shot("disco-sem-espaco");
        p.tap(550, 10 + 308);
        must(!p.g.disc.busy() && to.dir.list().length == 0, "montou sem espaço");
        to.free = 1L << 40;
        p.tap(673, 10 + 27); ps1(p);

        // encheu no meio, som que não abre, e parar no meio
        to.full = true; make(p); to.full = false;
        must(p.g.disc.said().equals(Burn.SPACE) && to.dir.list().length == 0, "disco cheio: " + p.g.disc.said() + java.util.Arrays.toString(to.dir.list()));
        p.shot("disco-encheu");
        File sound = new File(dir, "meu-disco2.som"), away = new File(dir, "meu-disco2.fora");
        must(sound.renameTo(away), "tirar o som");
        make(p);
        must(p.g.disc.said().contains("o som sumiu") && to.dir.list().length == 0, "som que sumiu: " + p.g.disc.said());
        must(away.renameTo(sound), "devolver o som");
        p.holdPcm = true;
        p.tap(550, 10 + 308);
        p.until(() -> p.g.disc.said().startsWith("Gravando"), 16, "começar a gravar");
        p.step(16);
        must(p.g.disc.busy() && to.dir.list().length == 1, "gravando");
        must(p.jobs.size() == 1 && p.jobs.get(0).text().startsWith("Gravando"), "fora da tela, o disco aparece: " + p.jobs.size());
        p.shot("disco-gravando");
        p.g.key(Game.Key.BACK); p.step(16);
        must(!p.g.disc.open && p.g.screen == Game.Screen.STUDIO && p.g.disc.busy(), "voltar fecha só o cartão, e o disco segue");
        ps1(p); p.tap(180, 10 + 308);               // Parar
        p.holdPcm = false;
        p.until(() -> !p.g.disc.busy(), 16, "parar");
        must(p.g.disc.said().startsWith("Parado") && to.dir.list().length == 0, "parar deixou " + java.util.Arrays.toString(to.dir.list()));

        p.told.clear();
        make(p); p.until(() -> p.jobs.isEmpty(), 16, "fim do trabalho do disco");
        must(p.told.get(0).startsWith("Disco de PS1 pronto | Disco pronto: "), "aviso do disco: " + p.told);
        p.g.disc.close(); p.g.toMenu(); p.g.visit("disco"); p.step(16);
        must(p.g.disc.open && p.g.screen == Game.Screen.STUDIO, "o toque abre o cartão do disco");
        p.shot("disco-pronto");
        File[] got = to.dir.listFiles(), want = made.listFiles((d, n) -> n.endsWith(".zip"));
        must(got.length == 1 && got[0].getName().equals(want[0].getName()), p.g.disc.said() + " " + java.util.Arrays.toString(got));
        byte[] a = Files.readAllBytes(got[0].toPath()), b = Files.readAllBytes(want[0].toPath());
        for (int i = 0; i < Math.min(a.length, b.length); i++) if (a[i] != b[i]) must(false, "disco diferente do da web no byte " + i + " (setor " + (i - 30 - got[0].getName().length()) / Disc.SECTOR + ", " + (i - 30 - got[0].getName().length()) % Disc.SECTOR + "): " + a[i] + " x " + b[i]);
        must(a.length == b.length, "tamanho: " + a.length + " x " + b.length);
        must(!new File(cache, "disco.ogg").exists(), "ficou a cópia do som do jogo");
        p.tap(180, 10 + 308);                               // Montar outro disco
        must(p.g.disc.open && p.g.disc.said().isEmpty(), "montar outro");

        // no aparelho mais estreito, e na apresentação das dicas
        Check.studioDir = dir; Check.place = to;
        final Check.Phone n;
        try { n = new Check.Phone(640, new HashMap<>(), null, true); } finally { Check.studioDir = null; Check.place = null; }
        n.step(16); Check.plank(n, 1); n.shot("disco-estudio-640");
        n.tap(401, 28); n.step(16); n.shot("disco-640");
        System.out.println("  ok   disco: " + a.length / 1000000 + " MB iguais aos da web, byte a byte; parar, disco cheio e som que falta não deixam sobra");
    }
    /** Em Minhas Músicas: Mais, Baixar para PS1. */
    private static void ps1(Check.Phone p) { p.step(16); Check.on(p, "Mais"); Check.on(p, "Baixar para PS1"); }
    private static void make(Check.Phone p) throws Exception {
        p.tap(550, 10 + 308);
        must(p.g.disc.busy() || !p.g.disc.said().isEmpty(), "o botão de montar não pegou");
        p.until(() -> !p.g.disc.busy(), 16, "montar o disco");
        p.step(16);
    }

    /** Tom puro em várias taxas: sai com a mesma altura, força e duração, sem chiado; mono vira os dois lados, e o centro do 5.1 entra. */
    private static void rate() throws Exception {
        for (int rate : new int[] {8000, 22050, 32000, 44100, 48000, 96000}) for (int channels : new int[] {1, 2, 6}) {
            List<int[]> out = new ArrayList<>();
            Burn.Rate r = new Burn.Rate((a, b) -> out.add(new int[] {a, b}));
            short[] s = new short[rate * channels];
            for (int i = 0; i < rate; i++) s[i * channels + (channels == 6 ? 2 : 0)] = (short) Math.round(10000 * Math.sin(2 * Math.PI * 1000 * i / rate));
            for (int i = 0; i < s.length; i += 600) r.add(java.util.Arrays.copyOfRange(s, i, Math.min(s.length, i + 600)), Math.min(600, s.length - i), channels, rate);
            r.end();
            double loud = channels == 6 ? 7000 : 10000, noise = 0;
            must(Math.abs(out.size() - 44100) <= 1, rate + " Hz: " + out.size() + " amostras em um segundo");
            for (int i = 500; i < 43500; i++) {
                double e = out.get(i)[0] - loud * Math.sin(2 * Math.PI * 1000 * i / 44100.0);
                noise += e * e;
                must(out.get(i)[1] == (channels == 2 ? 0 : out.get(i)[0]), "canais, " + channels);
            }
            noise = Math.sqrt(noise / 43000);
            must(noise < 5, rate + " Hz, " + channels + " canais: erro " + noise);
        }
    }
    private static void crc() {
        byte[] b = new byte[70001];
        new java.util.Random(9).nextBytes(b);
        for (int cut : new int[] {0, 1, 4097, 70001}) {
            CRC32 x = new CRC32(), y = new CRC32(), z = new CRC32();
            x.update(b, 0, cut); y.update(b, cut, b.length - cut); z.update(b);
            must(Burn.join(x.getValue(), y.getValue(), b.length - cut) == z.getValue(), "soma em dois pedaços, " + cut);
        }
    }
}
