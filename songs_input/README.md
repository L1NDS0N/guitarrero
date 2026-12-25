# Suas músicas

Uma pasta por música, no formato do Chorus Encore / Clone Hero:

    songs_input/
      Artista - Musica/
        notes.chart          (sem ele, as notas são criadas a partir do áudio)
        song.ini             (opcional: name, artist)
        song.ogg guitar.ogg  (ogg/opus/mp3/wav/flac; stems são mixados)

- `notes.mid` não é lido e arquivos `.sng` são pulados com aviso.
- Cada música vira uma faixa CD-DA. O disco comporta cerca de 74 minutos.
- Áudio solto (`Artista - Musica.mp3`) vira música com notas criadas pelo transpilador.
- Dificuldades que faltarem no chart são derivadas do Expert.
- Pastas `Vol1` a `Vol6` são os discos temáticos: `VolN/<categoria>/<música>`, montados com `make disc DISC=VolN`.
- `make import` cria essas pastas a partir do que estiver em `raw_downloads/`. O inventário fica em `library.json`, e
  artista fora das regras vai para `Vol_Extras`.
- Pasta vazia = o disco sai com a música de fábrica, Na Gruta do Rei da Montanha.
- O conteúdo daqui fica fora do git (direitos autorais).
