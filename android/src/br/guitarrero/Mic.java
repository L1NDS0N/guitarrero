package br.guitarrero;

/** Microfone visto pelo jogo; DeviceMic é o do aparelho, e os testes usam um de mentira. */
interface Mic {
    interface Into {
        void block(float[] pcm, int n, int rate);           // n amostras de -1 a 1, na linha do microfone; nada fica guardado
        void fail(String why);                              // em qualquer linha; o microfone já fechou
    }
    void open(Into to);                                     // pergunta à pessoa, se o Android ainda não perguntou
    default void open(Into to, boolean clean) { open(to); }     // clean: sem o que o próprio aparelho está tocando, para cantar sem fone
    void close();                                           // não espera; de qualquer linha
    String out();                                           // por onde o som sai: alto-falante, fio, ou bluetooth e o nome do fone
}
