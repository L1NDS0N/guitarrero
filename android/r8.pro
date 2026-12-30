# O que o R8 não vê ser chamado. O resto pode sumir, se ninguém usa, ou trocar de nome.
# Nascem do manifesto
-keep class br.guitarrero.MainActivity, br.guitarrero.Away, br.guitarrero.Installed, br.guitarrero.Bell { <init>(); }
# Chamados pelo JavaScript das páginas (WebVoice, WebEar, WebHand), pelo nome
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
-keepattributes RuntimeVisibleAnnotations,SourceFile,LineNumberTable
-allowaccessmodification
-repackageclasses
