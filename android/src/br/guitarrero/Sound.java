package br.guitarrero;

import java.io.File;
import java.io.IOException;

/** Som visto pelo jogo; DeviceSound é o do aparelho, e os testes usam um relógio de mentira. */
interface Sound extends Gesto.Out {
    /** silence: ms calados antes da música, que o arquivo não tem. own: a faixa do instrumento, para somar por cima, ou null. */
    void load(String asset, File file, int silence, Lift own) throws IOException;
    void start(int ms);
    void start(int ms, float rate);                                        // rate: 1, ou mais devagar onde slows()
    default void pace(float rate) { }                                       // na sala: um pouco mais depressa ou mais devagar, sem parar, até a música chegar à hora combinada (Sync.Chase)
    boolean slows();
    void stop();
    boolean playing();
    double position();
    void duck(boolean on);
    void fx(String name, float rate, float vol);            // os do erro, miss e snap, têm volume próprio (Cries); miss com vol 0, sem o grito
    void lever(int way, int semis);                         // alavanca da guitarra (luas do toque): 1, o tom desce; 2, volta; 3, a lua escapou, e ela se cala. semis: do mi até o acorde da hora
    void ambience(boolean on);
    /** O volume da música do menu, de 0, desligada, a 3; ela toca junto com a noite. */
    void theme(int level);
    void lower(boolean on);                                                 // música mais baixa enquanto a outra pessoa fala
    default void pedals(java.util.List<org.json.JSONArray> chains, org.json.JSONObject amp, boolean drums) { }      // os pedais ligados e o amplificador (Pedal), para a faixa do instrumento
    default void sway(boolean held, double bend) { }                        // a nota longa na mão e o balanço
    default void choir(int semi) { }                                        // cantando: a segunda voz de agora, em semitons (Coro); 0 cala
    default boolean gesturing() { return false; }                           // há faixa separada para o gesto mexer (Gesto)
    @Override default void gesture(int kind, double len) { }
    @Override default void turn(double part, boolean won) { }
    @Override default void cut() { }
    default void hear(java.util.List<org.json.JSONArray> chains, org.json.JSONObject amp, String part) { }        // prévia da pedaleira, em repetição; null cala
    default void lean(double bend) { }                                      // o balanço da prévia; ela se cala sozinha se isto parar de chegar
    // A prévia do menu (Preview): um tocador à parte, direto do arquivo, que não passa pelo relógio da partida. turn: a vez; quem abre atrasado se joga fora
    default void peekOpen(int turn, String asset, File file) throws IOException { }
    default void peekAt(int ms) { }
    default void peekPause() { }
    default void peekClose(int turn) { }                                    // só o daquela vez; 0, qualquer um
    default int peekPos() { return 0; }                                     // no arquivo; no fim, Integer.MAX_VALUE
    default void hushNight(boolean on) { }                                  // cala os sons do menu enquanto a prévia toca
    void wide(boolean on);                                                  // a música se abre no modo azul, e o instrumento sobe mais
}
