from pypdf import PdfReader
import sys, json, shapely as sh
from pathlib import Path
import cv2, re, numpy as np
d=PdfReader(sys.argv[1]).pages[0].get_contents().get_data().decode('latin-1').replace('\r\n','\n')
lines=np.zeros((4686,5940),'uint8')
# Convert the CAD coordinates into screen space (rotation 270)
def coord(x,y):return [5940-int(y),4686-int(x)]
labels={int(id):coord(int(x)+19,int(y)-(15 if len(id)==1 else 30)) for x,y,id in re.findall(r'(\d+) (\d+) Tm\s+0 Tc\s+100 Tz\s+\((\d+)\) Tj',d)}
for i,j in [(9470938,9592296),(9706613,9818635),(9822432,9827332),(10180454,len(d))]:
    segs=re.findall(r'(\d+ \d+ m\n(?:\d+ \d+ l\n)+)',d[i:j])
    for seg in segs:
        pts=np.array([coord(x,y) for x,y in re.findall(r'(\d+) (\d+) [ml]',seg)],np.int32)
        cv2.polylines(lines,[pts],True,1,1)
# Close plotting gaps before using the printed numbers as component seeds.
_,m=cv2.connectedComponents(1-cv2.dilate(lines,np.ones((10,10),'uint8')))
keys=[m[y,x] for x,y in labels.values()]
assert len(set(keys))==len(keys)==60 and min(keys)>1
mask=np.where(np.isin(m,keys+[1]),m,0)
_,near=cv2.distanceTransformWithLabels((mask==0).astype('uint8'),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_CCOMP)
# Shared linework for gap-free simplification.
edges=[]
for axis in (0,1):
    y,x=np.nonzero(np.diff(near,axis=axis))
    edges.append(np.stack([np.stack([x+axis,y+1-axis],1),np.stack([x+1,y+1],1)],1))
polys=sh.get_parts(sh.polygonize(sh.linestrings(np.concatenate(edges))))
areas=[next(p for p in polys if p.contains(sh.Point(x,y))) for x,y in labels.values()]
areas=sh.coverage_simplify(areas,14)
assert sh.coverage_is_valid(areas)
x0,y0,x1,y1=sh.total_bounds(areas)
def xy(x,y):return [round((x-x0)/5),round((y-y0)/5)]
data=[]
for i,p in enumerate(areas,1):
    c=sh.maximum_inscribed_circle(p,tolerance=1)
    a,b=xy(*c.coords[0])
    x,y=xy(*p.bounds[:2])
    u,v=xy(*p.bounds[2:])
    data.append(dict(id=i,x=a,y=b,box=[x,y,u-x,v-y],points=[xy(*pair) for pair in p.exterior.coords[:-1]]))
    print(i,a,b,round(c.length/5),end=' | ')
print(xy(x1,y1))
Path('src/wards.json').write_text(json.dumps(data,separators=(',',':')))
