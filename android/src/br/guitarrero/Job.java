package br.guitarrero;

/** Um trabalho demorado. Quem o começa chama host.begin e, no fim, host.end: com o jogo fora da tela, o aparelho o mantém vivo e o mostra numa notificação (Away). */
abstract class Job {
    volatile String at;                                     // a tela aonde leva o toque na notificação (Game.visit); no fim pode ser outra
    Job(String at) { this.at = at; }
    abstract String title();                                // perguntados de segundo em segundo, na linha da tela do aparelho
    abstract String text();
    abstract float done();                                  // 0 a 1
    abstract void stop();
    /** O jogo está fechando. */
    void leave() { stop(); }
    String later() { return "Abra o jogo e comece de novo."; }
}
