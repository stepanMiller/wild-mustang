"""Original, repeatable grayscale detail for frontier buildings. Pillow and NumPy."""
from pathlib import Path
import numpy as np
from PIL import Image

out = Path(__file__).resolve().parents[3] / "public/assets/prairie"
rng = np.random.default_rng(1876)
n = 512
y, x = np.mgrid[:n, :n]
tau = 2 * np.pi

def noise(cols, rows):
    grid = rng.normal(size=(rows, cols))
    u, v = x * cols / n, y * rows / n
    a, b = u.astype(int), v.astype(int)
    u, v = u % 1, v % 1
    u, v = u*u*(3-2*u), v*v*(3-2*v)
    return ((1-u)*grid[b,a] + u*grid[b,(a+1)%cols])*(1-v) + ((1-u)*grid[(b+1)%rows,a]+u*grid[(b+1)%rows,(a+1)%cols])*v

def save(name, value):
    pixels = np.clip(value, 0, 255).astype(np.uint8)
    Image.fromarray(pixels).save(out / ("mill-" + name + ".webp"), quality=88, method=6)

dust = noise(32,32)*2.5 + rng.normal(size=x.shape)*3
wave = 2.7*noise(3,7) + 0.8*noise(12,18)
for cx, cy, size in [(73,97,9),(363,266,10),(204,411,6)]:
    dx, dy = (x-cx+n/2)%n-n/2, (y-cy+n/2)%n-n/2
    wave += size*np.sign(dy)*np.exp(-((dx/42)**2+(dy/14)**2))
grain = 10*np.sin(tau*(y+wave)/7) + 4*np.sin(tau*(y+wave)/3) + 10*noise(6,121)+4*noise(18,200)
raw = 204 + .7*grain + 9*noise(4,23) + dust
save("sawn-oak",raw)
course = y%64
lap = raw-42*np.exp(-course/5)+10*np.exp(-(63-course)/3)
for row in range(8):
    line = (311+row*79)%n
    band = (y//64==row)
    lap -= 33*band*np.exp(-((x-line)/1.25)**2)
    for offset in [-8,8]:
        for v in [16,49]:
            lap -= 42*np.exp(-(((x-line-offset)/1.7)**2+((y-row*64-v)/1.7)**2))
save("clapboard",lap)
# Hammered standing-seam sheet with zinc bloom and oxidation along the folds.
seam = x%86
metal = 205+7*noise(7,5)+4*noise(46,18)+4*dust - 45*np.exp(-seam/4)+23*np.exp(-(85-seam)/2)
save("galvanized-tin",metal)
# Broken-joint stone foundation and chimney brickwork.
row = (y//64).astype(int)
joint = (x+(row%2)*64)%128
mortar = np.minimum(np.minimum(joint,128-joint),np.minimum(y%64,64-y%64))
stones = 189+15*noise(11,8)+12*noise(31,30)+dust
save("masonry",np.where(mortar<3,109+noise(31,30)*7,stones))
# Old single glazing. Reflections fall behind sheer cotton and the real muntins.
curtain = np.minimum(x,n-x) < (24+48*np.maximum(0,np.cos(y/n*np.pi)))
pane = 95+59*(1-y/n) + 17*noise(4,3) + 14*np.exp(-((x*.78+y-305)/54)**2)
pane = np.where(curtain,155+25*np.cos(x*.27+y*.006)+18*(1-y/n),pane)
pane += 17*np.exp(-np.minimum(y,n-y)/7) + rng.normal(size=x.shape)*2
save("window",pane)

# Packed earth with fine mineral grain and shallow wagon-wheel impressions.
sand = 188+8*noise(11,9)+6*noise(29,37)+8*noise(101,111)+rng.normal(0,6,x.shape)
for _ in range(680):
    cx, cy = rng.integers(n,size=2)
    sx, sy = rng.uniform(1.0,3.5),rng.uniform(.7,2.4)
    for yy in range(-4,5):
        for xx in range(-5,6):
            d=(xx/sx)**2+(yy/sy)**2
            if d<1:
                sand[(cy+yy)%n,(cx+xx)%n] += (1-d)*(22 if yy<0 else -23)
save("road-grit",sand)
