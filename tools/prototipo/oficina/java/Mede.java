package br.prova; import java.nio.file.*;
class Mede { public static void main(String[] a) throws Exception { Tinta.data(Files.readAllBytes(Paths.get("br/prova/Tinta.bin"))); byte[] b=Files.readAllBytes(Paths.get("c.raw")), w=Files.readAllBytes(Paths.get("w.raw"));
 int p=Tinta.fig_at(0,302,246); for(int i=0;i<b.length;i++) Tinta.M.put(p+i,b[i]); int n=357*616*4;
 for(int s=0;s<20;s++){ StringBuilder o=new StringBuilder("estilo "+s+" ms:"); for(int k=0;k<4;k++){ long t=System.nanoTime(); Tinta.scene(357,616,130f,178.5f,342f,1f); Tinta.stick(0,0,0,1,0); Tinta.paint(s,0,0); o.append(" "+(System.nanoTime()-t)/1000000);}
  int q=Tinta.out_at(), dif=0, max=0; for(int i=0;i<n;i++){int d=Math.abs((Tinta.M.get(q+i)&255)-(w[s*n+i]&255)); if(d>2)dif++; if(d>max)max=d;} System.out.println(o+" | pontos diferentes "+dif+", maior "+max);} } }
