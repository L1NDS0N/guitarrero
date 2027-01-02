# O que o R8 não vê ser chamado. O resto pode sumir, se ninguém usa, ou trocar de nome.
# Nascem do manifesto
-keep class br.guitarrero.MainActivity, br.guitarrero.Away, br.guitarrero.Installed, br.guitarrero.Bell { <init>(); }
# Chamados pelo JavaScript das páginas (WebVoice, WebEar, WebHand), pelo nome
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
# As bibliotecas nativas acham os métodos pelo nome da classe (android/nativo/motor.c e mao.c)
-keep class br.guitarrero.Motor, br.guitarrero.Olho { native <methods>; }
# Chamados pelo Android a partir do 8; com o android.jar antigo do Ubuntu, o R8 não os reconhece e os tiraria
-keepclassmembers class * extends android.webkit.WebViewClient { public boolean onRenderProcessGone(...); }
-keepattributes RuntimeVisibleAnnotations,SourceFile,LineNumberTable
# Os nomes ficam (#283): o registro de erro que a pessoa copia tem de se ler como o código. Custam 12 KB
-dontobfuscate
-allowaccessmodification
-repackageclasses
