package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Instrumento MIDI: os bytes viram apertos das seis cores. Quem fala com o Android é a DeviceMidi, da versão 6 em diante. */
final class Midi {
    static final int TAP = 90;                              // ms: bateria não avisa que soltou, então a nota conta como um toque curto
    private static final int DRUMS = 9;                     // canal 10, o da percussão
    private static final int[] KEYS = {60, 62, 64, 65, 67, 69};         // Dó, Ré, Mi, Fá, Sol e Lá da oitava central

    /** Peça da nota no canal da percussão, pela tabela do General MIDI (bumbo, caixa, chimbal, tambores e pratos), na ordem das cores; -1: outra coisa. Vale até a pessoa ensinar o mapa dela. */
    private static int piece(int note) {
        switch (note) {
            case 35: case 36: return 0;
            case 37: case 38: case 40: return 1;
            case 42: case 44: case 46: return 2;
            case 41: case 43: case 45: case 47: case 48: case 50: return 3;
            case 49: case 51: case 52: case 53: case 55: case 57: case 59: return 4;
            default: return -1;
        }
    }

    private final Game.Host host;
    private final Pads.Out out;
    private final List<Port> ports = new ArrayList<>();
    private long now;                                       // hora do último quadro
    volatile String error = "";
    // Ensinando
    private Port pupil;
    private int[] fresh;
    private int step;
    private boolean offs;                                   // o instrumento avisa que soltou
    private String said = "";

    Midi(Game.Host host, Pads.Out out) { this.host = host; this.out = out; }

    /** Um instrumento ligado. */
    final class Port {
        final String id, name;
        private int[] map;                                  // nota de cada cor; -1: nenhuma
        private boolean taps, own;
        private final int[] on = new int[6];                // nota que segura cada cor; -1: solta
        private final long[] until = new long[6];           // hora de soltar sozinha; 0: espera o aviso
        private int status, first = -1;                     // mensagem pela metade: ela pode vir partida, e o status pode não se repetir
        private Port(String id, String name) {
            this.id = id; this.name = name;
            Arrays.fill(on, -1);
            use(host.load("midi/" + id, ""));
        }
        private void use(String saved) {
            map = KEYS.clone(); taps = own = false;
            String[] s = saved.split(" ");
            if (!saved.matches("(-1|\\d{1,3})( (-1|\\d{1,3})){5} [01]")) return;
            for (int i = 0; i < 6; i++) map[i] = Integer.parseInt(s[i]);
            taps = s[6].equals("1");
            own = true;
        }
        boolean own() { return own; }

        void bytes(byte[] b, int from, int n) {
            synchronized (Midi.this) {
                if (!ports.contains(this)) return;
                for (int i = from; i < from + n; i++) one(b[i] & 255);
            }
        }
        private void one(int b) {
            if (b >= 0xf8) return;                          // relógio e afins: podem cair no meio de outra mensagem
            if (b >= 0x80) { status = b < 0xf0 ? b : 0; first = -1; return; }         // do sistema (SysEx também): o resto é ignorado até o próximo status
            if (status == 0) return;
            int kind = status >> 4;
            if (kind == 12 || kind == 13) return;           // programa e pressão do canal: um byte só
            if (first < 0) { first = b; return; }
            int note = first;
            first = -1;
            if (kind == 9 && b > 0) press(note, (status & 15) == DRUMS);
            else if (kind == 8 || kind == 9) loose(note);
            else if (kind == 11 && (note == 120 || note >= 123)) for (int c = 0; c < 6; c++) up(c);        // "solte tudo"
        }
        private void press(int note, boolean drum) {
            if (this == pupil) { take(note); return; }
            for (int c = 0; c < 6; c++) if (map[c] == note || drum && !own && piece(note) == c) {
                up(c);                                      // bateu de novo antes de soltar: é outro toque
                on[c] = note;
                until[c] = drum || taps ? now + TAP : 0;
                out.color(c, true);
            }
        }
        private void loose(int note) {
            if (this == pupil) offs = true;
            for (int c = 0; c < 6; c++) if (on[c] == note && until[c] == 0) up(c);
        }
        private void up(int c) { if (on[c] >= 0) { on[c] = -1; until[c] = 0; out.color(c, false); } }
    }

    synchronized Port open(String id, String name) {
        Port p = new Port(id, name);
        ports.add(p);
        error = "";
        return p;
    }
    synchronized void close(Port p) {
        if (!ports.remove(p)) return;
        for (int c = 0; c < 6; c++) p.up(c);
        if (p == pupil) pupil = null;
    }
    synchronized List<Port> ports() { return new ArrayList<>(ports); }
    /** A cada quadro, na hora dele. */
    synchronized void tick(long t) {
        now = t;
        for (Port p : ports) for (int c = 0; c < 6; c++) if (p.until[c] != 0 && t >= p.until[c]) p.up(c);
    }

    synchronized void learn(Port p) {
        if (!ports.contains(p)) return;
        for (int c = 0; c < 6; c++) p.up(c);
        pupil = p; step = 0; offs = false; said = "";
        fresh = new int[] {-1, -1, -1, -1, -1, -1};
    }
    synchronized void cancel() { pupil = null; }
    synchronized void forget(Port p) { host.save("midi/" + p.id, ""); p.use(""); }
    synchronized boolean learning() { return pupil != null; }
    synchronized boolean canSkip() { return pupil != null && step >= Pads.NEED; }
    synchronized void skip() { if (canSkip()) next(); }
    synchronized int asked() { return pupil == null ? -1 : step; }
    synchronized String said() { return said; }
    synchronized boolean taught(int c) { return pupil != null && c < 6 && fresh[c] >= 0; }
    private void take(int note) {
        for (int n : fresh) if (n == note) { said = "Essa já foi. Toque outra."; return; }
        fresh[step] = note;
        next();
    }
    private void next() {
        said = "";
        if (++step < 6) return;
        StringBuilder b = new StringBuilder();
        for (int n : fresh) b.append(n).append(' ');
        Port p = pupil;
        pupil = null;
        String s = b.append(offs ? 0 : 1).toString();       // nenhuma soltou até aqui: é bateria, ou se comporta como uma
        host.save("midi/" + p.id, s);
        p.use(s);
    }
}
