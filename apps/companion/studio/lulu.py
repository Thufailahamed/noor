"""Build Lulu. Coordinates in Blender metres, looking down -Y. Rigid joint hierarchy."""
import bpy as b, os
from math import sin, cos, pi, sqrt, exp
from mathutils import Vector, noise
b.ops.wm.read_factory_settings(use_empty=True)
root=os.path.dirname(os.path.abspath(__file__))
b.context.preferences.filepaths.save_version=0

def node(name,parent=None,pos=(0,0,0),data=None):
    ob=b.data.objects.new(name,data)
    b.context.collection.objects.link(ob)
    ob.parent=parent
    ob.location=pos
    return ob

def paint(name,hex,rough=.77):
    m=b.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=[(int(hex[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
    p.inputs['Roughness'].default_value=rough
    return m

wool=paint('Fleece','fff4df')
face=paint('Biscuit','f5cca5')
muzzle=paint('Oat','fff0d6')
pink=paint('Velvet','e78f80')
ink=paint('Cocoa','4a2827')
nose=paint('Nose','9b5350',.46)
iris=paint('Honey','965630',.32)
pupil=paint('Pupil','251725',.24)
glint=paint('Glint','ffffff')
teal=paint('Jade','238777')
gold=paint('Amber','ffc550',.35)
red=paint('Hibiscus','eb6861')

# Custom latitude rings. Displace the fleece in object space so seams meet.
def form(parent,mat,pos,r,shape=None,n=20,name=None):
    verts=[]; faces=[]
    for j in range(n//2+1):
        a=pi*(j*2/n-.5)
        for i in range(n):
            u=i*2*pi/n
            x,y,z=cos(a)*cos(u),cos(a)*sin(u),sin(a)
            if shape: x,y,z=shape(x,y,z)
            verts.append((x*r[0],y*r[1],z*r[2]))
            if j:
                k=(j-1)*n+i
                l=(j-1)*n+(i+1)%n
                faces.append((k,l,l+n,k+n))
    mesh=b.data.meshes.new(name or mat.name)
    mesh.from_pydata(verts,[],faces)
    mesh.materials.append(mat)
    for f in mesh.polygons: f.use_smooth=True
    return node(name or mat.name,parent,pos,mesh)

def crimp(scale):
    def warp(x,y,z):
        v=Vector((x,y*1.12,z))*scale
        s=1+.072*noise.noise(v)+.023*noise.noise(v*2.2)
        return x*s,y*s,z*s
    return warp

def stroke(parent,mat,pts,width):
    d=b.data.curves.new('Line','CURVE'); d.dimensions='3D'
    d.bevel_depth=width; d.bevel_resolution=2; d.resolution_u=6
    spline=d.splines.new('BEZIER'); spline.bezier_points.add(len(pts)-1)
    for p,co in zip(spline.bezier_points,pts):
        p.co=co[:3]; p.radius=co[3] if len(co)>3 else 1
        p.handle_left_type=p.handle_right_type='AUTO'
    d.materials.append(mat)
    return node('Line',parent,data=d)

body=node('Lulu')
chest=node('Spine',body,(0,0,.79))
form(chest,wool,(0,.06,0),(.535,.755,.55),crimp(5.6),80)
tail=node('Tail',chest,(0,.69,.07))
form(tail,wool,(0,.14,.04),(.14,.235,.145),crimp(2),24)
for s,label in [(-1,'L'),(1,'R')]:
    for f,y in [('Front',-.37),('Hind',.48)]:
        leg=node(f+label,body,(s*.275,y,.66))
        form(leg,wool,(0,0,-.105),(.177,.18,.23),crimp(2.4),28)
        form(leg,face,(0,0,-.333),(.105,.108,.26),lambda x,y,z:(x*(1+.19*z),y,z))
        form(leg,ink,(0,-.018,-.574),(.104,.132,.099),lambda x,y,z:(x*(1-.12*z),y-.18*z*z,max(-.84,z)))
        stroke(leg,nose,[(0,-.148,-.61,.3),(0,-.149,-.574),(0,-.134,-.53,.1)],.007)

head=node('Neck',chest,(0,-.51,.54))
form(head,wool,(0,.04,.085),(.65,.545,.594),crimp(4.8),72)
form(head,face,(0,-.188,.012),(.57,.472,.529),lambda x,y,z:(x*(1+.085*z),y+.11*z,z),56)
form(head,muzzle,(0,-.558,-.197),(.292,.162,.19),n=40)
jaw=node('Jaw',head,(0,-.707,-.247))
form(jaw,ink,(0,0,0),(.063,.011,.052))
form(jaw,pink,(0,-.008,-.022),(.042,.007,.023))
form(head,nose,(0,-.716,-.149),(.089,.036,.055),lambda x,y,z:(x*(1+.55*z),y,z),28)
stroke(head,ink,[(0,-.721,-.18),(0,-.719,-.236)],.008)
for s,label in [(-1,'L'),(1,'R')]:
    stroke(head,ink,[(0,-.719,-.231),(.066*s,-.713,-.251),(.128*s,-.693,-.215,.25)],.011)
    # Slightly concave pinnae, with the inside inset from the rim.
    ear=node('Ear'+label,head,(s*.49,.012,.19))
    def pinna(x,y,z):
        t=s*x
        return x,y+.48*(1-x*x)*(1-z*z),z*(1+.24*t)-.73*t-.27*t*t
    form(ear,face,(s*.255,0,-.101),(.347,.122,.167),pinna,40)
    form(ear,pink,(s*.277,-.04,-.116),(.269,.095,.115),lambda x,y,z:pinna(x,y,z-.37*s*x),36)
    lid=node('Lid'+label,head,(s*.264,-.595,-.012))
    lid.rotation_euler.z=s*.41
    stroke(lid,ink,[(-.106,.007,.014,.15),(0,-.014,-.022),(.106,.007,.014,.15)],.014)
    eye=node('Eye'+label,head,(s*.264,-.588,.003))
    eye.rotation_euler.z=s*.41
    form(eye,ink,(0,0,0),(.128,.056,.158),n=32)
    form(eye,iris,(0,-.016,-.011),(.116,.052,.138),n=28)
    gaze=node('Gaze'+label,eye)
    form(gaze,pupil,(-s*.009,-.042,.011),(.097,.041,.118),n=32)
    form(gaze,glint,(-.039,-.079,.066),(.034,.013,.034),n=16)
    form(gaze,glint,(.048,-.076,-.038),(.014,.008,.014),n=12)
    brow=node('Brow'+label,head,(s*.26,-.544,.216))
    brow.rotation_euler.z=s*.46
    stroke(brow,ink,[(-s*.069,0,0,.32),(0,0,.022),(s*.077,0,-.007,.15)],.015)
    blush=form(head,pink,(s*.378,-.526,-.144),(.084,.015,.039))
    blush.rotation_euler.z=s*.69
    for i in range(3):
        form(head,nose,(s*(.155+.036*i),-.694+.016*i,-.16-.028*(i%2)),(.009,)*3,n=10)

tuft=node('Forelock',head,(0,-.282,.408))
for x,y,z,r in [(-.39,0,-.018,.165),(.39,0,-.002,.174),(-.225,-.055,.079,.199),(.189,-.081,.093,.216),(-.048,-.153,.026,.201),(.01,-.005,.162,.177)]:
    form(tuft,wool,(x,y,z),(r,r*.91,r*.94),crimp(2.3),32)
# Embroidered neck wrap, mounted below the chin.
scarf=node('Scarf',chest,(0,-.424,.091))
for z,r,mat in [(0,.114,teal),(-.079,.046,gold),(.061,.074,teal)]:
    pts=[]
    for i in range(16):
        a=2*pi*i/16
        pts.append((.481*cos(a),.435*sin(a),z+.119*sin(a)+.047*cos(a)))
    stroke(scarf,mat,pts,r).data.splines[0].use_cyclic_u=True
form(scarf,gold,(0,-.556,-.207),(.082,.033,.088))
form(scarf,teal,(0,-.583,-.207),(.051,.018,.056))
cap=node('Cap',head,(0,0,.556))
form(cap,teal,(0,0,.023),(.506,.446,.242),crimp(1.8),40)
form(cap,gold,(0,0,.248),(.081,.081,.066))
flower=node('Flower',head,(.448,-.37,.383))
for i in range(6):
    a=i*pi/3
    form(flower,red,(.087*cos(a),0,.087*sin(a)),(.082,.053,.079))
form(flower,gold,(0,-.052,0),(.069,.046,.07))
b.ops.object.select_all(action='DESELECT')
for ob in list(b.context.scene.objects):
    if ob.type=='CURVE': ob.select_set(True); b.context.view_layer.objects.active=ob
b.ops.object.convert(target='MESH')
b.ops.object.select_all(action='DESELECT')
# Bake short-range contact shading in vertex colors. Exclude removable clothing
# from the occluders, so undressing never leaves shadows on the coat.
from mathutils.bvhtree import BVHTree
b.context.view_layer.update()
meshes=[o for o in b.context.scene.objects if o.type=='MESH']
points=[]; polys=[]
for ob in meshes:
    if ob.parent in (cap,scarf,flower,jaw) or ob.parent.name.startswith(('Eye','Lid','Gaze','Brow')): continue
    offset=len(points)
    points.extend(ob.matrix_world@v.co for v in ob.data.vertices)
    polys.extend([i+offset for i in f.vertices] for f in ob.data.polygons)
tree=BVHTree.FromPolygons(points,polys)
for ob in meshes:
    mesh=ob.data
    if mesh.materials[0] in (glint,pupil,iris,ink): continue
    colors=mesh.color_attributes.new(name='Occlusion',type='BYTE_COLOR',domain='POINT')
    for v in mesh.vertices:
        n=ob.matrix_world.to_3x3()@v.normal
        u=n.orthogonal().normalized(); w=n.cross(u)
        at=ob.matrix_world@v.co+n*.004
        total=0
        for i in range(24):
            r=sqrt((i+.5)/24)
            d=n*sqrt(1-r*r)+(u*cos(i*2.4)+w*sin(i*2.4))*r
            dist=tree.ray_cast(at,d,.29)[3]
            if dist is not None: total+=(1-dist/.29)
        shade=1-.76*total/24
        colors.data[v.index].color=(shade,shade**1.28,shade**1.55,1)
b.ops.wm.save_as_mainfile(filepath=root+'/Lulu.blend',compress=True)
b.ops.export_scene.gltf(filepath=root+'/raw.glb',export_format='GLB',export_yup=True,export_vertex_color="ACTIVE")
