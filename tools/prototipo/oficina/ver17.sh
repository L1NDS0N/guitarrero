bash monta.sh 2>&1 | grep -E "error|tinta.wasm"; timeout 100 node prova17.cjs && python3 -c "
from PIL import Image,ImageDraw
b=open('p17.raw','rb').read();w,h=357,616;n=17;ref=Image.open('ref17.png').convert('RGB')
A=[Image.frombytes('RGBA',(w,h),b[i*w*h*4:(i+1)*w*h*4]).convert('RGB') for i in range(n)]
for part,(a,z) in enumerate(((0,6),(6,12),(12,17))):
  o=Image.new('RGB',(w*6,h*2))
  for i in range(a,z):
    o.paste(A[i],((i-a)*w,0)); c=i%6; r=i//6; o.paste(ref.crop((7+252*c,11+432*r,245+252*c,421+432*r)).resize((w,h)),((i-a)*w,h))
  o.save(f'c{part}.png')
b=open('b17.raw','rb').read();s=300;o=Image.new('RGB',(s*6,s*3),(40,24,16))
for i in range(n):
  m=Image.new('L',(s,s));ImageDraw.Draw(m).ellipse((8,8,s-8,s-8),fill=255);o.paste(Image.frombytes('RGBA',(s,s),b[i*s*s*4:(i+1)*s*s*4]).convert('RGB'),(i%6*s,i//6*s),m)
o.save('cb.png')"
