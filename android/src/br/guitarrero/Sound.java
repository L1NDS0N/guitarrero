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
    void lower(boolean on);                                                 // música mais baixa enquanto a outra pessoa fala
    interface Alive { boolean yes(); }
    void meme(File f, float vol, Alive a) throws IOException;                // toca por cima, num tocador à parte; espera o arquivo abrir, então chame fora da linha do desenho
    boolean memeOn();
    void memeStop();
    void wide(boolean on);                                                  // a música se abre no modo azul
}
