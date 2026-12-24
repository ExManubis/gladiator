"""Render ACCAD and the posed game skeleton. Run from anywhere with an output folder."""
import json, sys, subprocess
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from mocap import read_bvh, MOCAP

here = Path(__file__).resolve().parent
out = Path(sys.argv[1])
out.mkdir(exist_ok=True,parents=True)
raw = read_bvh(f'{MOCAP}/accad/Male2_bvh/Male2_B3_Walk.bvh')
# Left heel strike to the next left strike. Turn the diagonal path to +Z.
p = raw['pos'][192:313,[0,1,2,3,4,5,7,8,9,10,12,13,14,15,17,18,19,22,23,24,20,25]]/100
dx,_,dz = p[-1,0]-p[0,0]
a = np.arctan2(dx,dz)
c,s = np.cos(a),np.sin(a)
p = p @ np.array([[c,0,s],[0,1,0],[-s,0,c]])
frames = json.loads(subprocess.check_output(['node',here/'walk_reference.mjs']))
q = np.array([f['points'] for f in frames])
q[:,:,2] += np.array([f['z'] for f in frames])[:,None]
# Align by left ankle reaching the floor after swing. Keep the actual time base.
land = np.where((q[:-1,16,1]>.11)&(q[1:,16,1]<=.11))[0]+1
q = q[land[0]:land[1]+1]
cycles = [(p,raw['fps'],'ACCAD   /   Recorded walk'), (q,60,'GLADIATORES   /   Attendant')]
paper='#F6F2E9'; ink='#20323B'; left='#087E80'; right='#D25B32'; faint='#D8D4C9'
def label(d,xy,text,size=18,color=ink,bold=False):
    f=ImageFont.truetype('DejaVuSans'+('-Bold' if bold else '')+'.ttf',size)
    d.text(xy,text,font=f,fill=color)
def pose(d,j,x,y,k,front):
    # Approximate soles from ankle and ball markers, not skinned contact geometry.
    def pt(i):
        u,h,v=j[i]
        return (x+k*(u if front else v),y-k*h)
    def dot(at,r,col):
        u,v=at;d.ellipse((u-r,v-r,u+r,v+r),fill=col)
    def bone(i,b,w,col):
        r=round(k*w);d.line([pt(i),pt(b)],col,2*r)
        for t in (i,b):dot(pt(t),r,col)
    def limb(off,col):
        h=14+off*3;b=7+off*4
        bone(h,h+1,.046,col);bone(h+1,h+2,.032,col);bone(h+2,20+off,.023,col)
        bone(b,b+1,.031,col);bone(b+1,b+2,.025,col)
        for t in [h+1,h+2,b+1]:dot(pt(t),k*.013,paper)
    limb(0,left)
    bone(14,17,.052,ink);bone(0,3,.076,ink);bone(7,11,.041,ink);bone(3,5,.035,ink)
    u,v=pt(5);dot((u,v-.07*k),.087*k,ink)
    if not front:dot((u+.083*k,v-.064*k),.019*k,ink)
    limb(1,right)
    if front:limb(0,left)
    dot(pt(0),.018*k,paper)
def canvas(w,h,front):
    im=Image.new('RGB',(w,h),paper);d=ImageDraw.Draw(im)
    label(d,(30,16),'WALK    /    '+('FRONT' if front else 'PROFILE'),25,ink,True)
    label(d,(w-255,20),'Left limb',18,left,True);label(d,(w-140,20),'Right limb',18,right,True)
    return im,d
def metrics(data,hz):
    t=(len(data)-1)/hz
    return f'{(data[-1,0,2]-data[0,0,2])/t:.2f} m/s     {120/t:.0f} steps/min     {t:.2f} s per stride'
def centered(data,i):
    j=data[i].copy()
    j[:,2]-=j[0,2];j[:,0]-=data[:,0,0].mean()
    j[:,1]-=data[:,20:,1].min()-.023
    return j
for front in (False,True):
    im,d=canvas(1600,970,front)
    for row,(data,hz,title) in enumerate(cycles):
        y=453+row*421
        label(d,(30,y-387),title,21,ink,True);label(d,(410,y-385),metrics(data,hz))
        d.line((25,y,1575,y),faint,3)
        for n in range(8):
            x=121+194*n
            d.line((x,y-317,x,y),faint)
            pose(d,centered(data,round(n*(len(data)-1)/8)),x,y,175,front)
            label(d,(x-24,y+6),f'{n*12.5:g}%',16)
    label(d,(30,928),'One stride per row, aligned by phase.  •  Adapted from ACCAD, The Ohio State University, Open Motion Data Project (CC BY 3.0).',17)
    im.save(out/('Front.png' if front else 'Profile.png'))
# Show the same cycles on independent clocks, with moving floor marks.
video=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1080x680','-r','30','-i','-','-pix_fmt','yuv420p','-movflags','+faststart',out/'Walking.mp4'],stdin=subprocess.PIPE)
for frame in range(180):
    im,d=canvas(1080,680,False)
    for col,(data,hz,title) in enumerate(cycles):
        x=270+540*col
        label(d,(x-224,78),title,22,ink,True);label(d,(x-224,114),metrics(data,hz),17)
        loops,i=divmod(round(frame*hz/30),len(data)-1)
        dist=loops*(data[-1,0,2]-data[0,0,2])+data[i,0,2]-data[0,0,2]
        d.line((x-241,614,x+241,614),ink,2)
        for tick in range(-2,3):
            u=x+tick*120-(dist*240)%120
            if u>=x-241:d.line((u,614,u,626),ink,2)
        pose(d,centered(data,i),x,614,240,False)
    label(d,(30,643),'Real time  •  0.5 m marks  •  Adapted from ACCAD, The Ohio State University (CC BY 3.0)',17)
    video.stdin.write(im.tobytes())
video.stdin.close();video.wait()
