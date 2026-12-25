package br.guitarrero;

import java.io.File;
import java.io.IOException;

/** Som visto pelo jogo; DeviceSound é o do aparelho, e os testes usam um relógio de mentira. */
interface Sound {
    void load(String asset, File file, int silence) throws IOException;     // silence: ms calados antes da música, que o arquivo não tem
    void start(int ms);
    void stop();
    boolean playing();
    double position();
    void duck(boolean on);
    void fx(String name, float rate, float vol);
    void ambience(boolean on);
    void wide(boolean on);                                                  // a música se abre no modo azul
}
