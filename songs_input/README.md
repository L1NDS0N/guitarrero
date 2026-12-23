# Suas músicas

Uma pasta por música, no formato do Chorus Encore / Clone Hero:

    songs_input/
      Artista - Musica/
        notes.chart          (obrigatório)
        song.ini             (opcional: name, artist)
        song.ogg guitar.ogg  (ogg/opus/mp3/wav/flac; stems são mixados)

- Só `notes.chart` é lido. Pastas com `notes.mid` ou arquivos `.sng` são puladas com aviso.
- Cada música vira uma faixa CD-DA. O disco comporta cerca de 74 minutos.
- Pasta vazia = o build gera duas músicas de demonstração.
- O conteúdo daqui fica fora do git (direitos autorais).
