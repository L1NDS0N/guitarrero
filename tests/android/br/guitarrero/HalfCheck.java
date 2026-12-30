package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashSet;
import java.util.Set;

/** Os trechos já separados de uma música, guardados para continuar se o jogo fechar (#172). */
final class HalfCheck {
    private HalfCheck() { }
    static void run(File out) throws Exception {
        File cache = new File(out, "meio-cache"), song = new File(out, "meio-som"), other = new File(out, "meio-outro");
        cache.mkdirs(); new Half(cache).wipe();
        Files.write(song.toPath(), new byte[] {1, 2, 3}); Files.write(other.toPath(), new byte[] {1, 2, 4});
        String key = Half.key(song, "9|false");
        Check.must(key.equals(Half.key(song, "9|false")) && !key.equals(Half.key(other, "9|false")) && !key.equals(Half.key(song, "9|true")), "a chave é do som e do pedido");
        Check.must(new Half(cache).open(key) == 0, "começa do zero");
        Half h = new Half(cache);                           // o jogo fechou antes do primeiro trecho, e abriu de novo
        Check.must(h.open(key) == 0, "nenhum trecho ainda");
        for (int i = 0; i < 3; i++) h.put(i, new byte[] {(byte) i, 7});
        Check.must(new Half(cache).open(key) == 3 && Files.readAllBytes(h.piece(2).toPath())[0] == 2, "continua do quarto trecho");
        Files.write(new File(cache, "meio/3.novo").toPath(), new byte[] {1});
        Check.must(new Half(cache).open(key) == 3, "o trecho cortado ao gravar não conta");
        Check.must(h.piece(1).delete() && new Half(cache).open(key) == 1, "com um buraco, vale só até ele");
        Set<File> temp = new HashSet<>(Clean.temp(cache, new File(out, "meio-redes"), new java.util.ArrayList<>()));
        Check.must(temp.containsAll(Half.files(cache)) && temp.size() == 4, "a limpeza conta os trechos: " + temp);
        Half n = new Half(cache);
        Check.must(n.open(Half.key(other, "9|false")) == 0 && Half.files(cache).size() == 1, "outra música apaga os da anterior");
        n.put(0, new byte[] {5}); n.wipe(); n.put(1, new byte[] {5});
        Check.must(Half.files(cache).isEmpty() && !new File(cache, "meio").exists(), "pronta a música, nada sobra");
        System.out.println("  ok   separação pela metade: continua do trecho certo, e nada sobra");
    }
}
