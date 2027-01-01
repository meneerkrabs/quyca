"""Atlas propio de ramillas de la sabana. Python 3, Pillow. No requiere fotos."""
from math import cos, sin, pi
from random import Random
from PIL import Image, ImageDraw


def copa(tipo):
    azar = Random(581 + tipo)
    tipo %= 4
    u = azar.uniform
    imagen = Image.new('RGBA', (512,512), (68,86,45,0))
    pincel = ImageDraw.Draw(imagen)
    base = [(79,106,54), (48,82,57), (88,112,45), (116,138,69)][tipo]
    grupos = []
    for i in range(96):
        lado = 1 if i%2 else -1
        t = u(.05,.97)
        radio = (1-t)**.7 if tipo==1 else sin(pi*t)**.55
        x = 256+lado*radio*u(40,208)
        y = 421-t*375
        if tipo==3:
            y = 307-t*250
        if tipo==2:
            y = 365-t*305-abs(x-256)*.22
        grupos.append((x,y,u(.65,1.25)))
    for x,y,luz in grupos:
        origen=256, min(501,y+u(85,205))
        codo=256+(x-256)*.42, y+u(21,84)
        pincel.line([origen,codo,(x,y)],(69,58,43),width=3)
    for x,y,luz in grupos:
        for i in range(14):
            a = i*2.4
            r = u(7,44)
            cx,cy=x+cos(a)*r,y+sin(a)*r
            if tipo==1:
                cy=y+(cx-x)*(.48 if x>256 else -.48)+u(-10,10)
            elif tipo==3:
                cy=y+u(0,142)
                cx=x+(cx-x)*.52
            pincel.line([(x,y),(cx,cy)],(53,66,37),width=1)
            tono=luz*u(.66,1.23)*(1.25-cy*.0011)
            for j in range(36):
                a=u(0,2*pi)
                r=u(0,16)
                px,py=cx+cos(a)*r,cy+sin(a)*r
                if tipo==3:
                    px=cx+(px-cx)*.45
                    py+=u(0,32)
                h=u(2,6) if tipo!=1 else u(3,8)
                b=u(.9,2.7) if tipo not in (1,3) else 1.2
                a=u(1.15,1.97) if tipo==3 else a
                dx,dy=cos(a)*h,sin(a)*h
                vx,vy=-sin(a)*b,cos(a)*b
                valor=tono*u(.76,1.35)
                color=tuple(int(c*valor) for c in base)
                pincel.polygon([(px-dx,py-dy),(px+vx,py+vy),(px+dx,py+dy),(px-vx,py-vy)],color)
    return imagen


if __name__ == '__main__':
    atlas=Image.new('RGBA',(1248,832))
    for i in range(6):
        atlas.paste(copa(i if i<5 else 6).resize((416,416), Image.Resampling.LANCZOS),(416*(i%3),416*(i//3)))
    atlas.save('data/parques/copas.webp', quality=87, method=6)