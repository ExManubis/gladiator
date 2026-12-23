"""Writes skeleton.json: the rest skeleton of a 1.75 m athletic man. Any other body with the same bone names can take its place."""
import json, os
J = dict(root=[0, 0, 0], pelvis=[0, .955, 0], spine_01=[0, 1.02, -.012], spine_02=[0, 1.13, -.004], spine_03=[0, 1.25, -.012], neck_01=[0, 1.475, -.012], head=[0, 1.575, .012])
def half(m):
    s = 'l' if m > 0 else 'r'; P = lambda x, y, z: [round(m * x, 4), round(y, 4), round(z, 4)]
    J.update({f'clavicle_{s}': P(.022, 1.415, .02), f'upperarm_{s}': P(.183, 1.425, -.012), f'lowerarm_{s}': P(.387, 1.221, -.018), f'hand_{s}': P(.565, 1.045, .008),
              f'thigh_{s}': P(.092, .925, .0), f'calf_{s}': P(.102, .497, .008), f'foot_{s}': P(.108, .082, -.016), f'ball_{s}': P(.116, .02, .122)})
    d = .7071; o = [.565, 1.045, .008]
    for f, x, z, l in (('index', .088, .030, (.040, .024)), ('middle', .090, .008, (.044, .027)), ('ring', .085, -.013, (.041, .026)), ('pinky', .077, -.033, (.032, .020))):
        for i, r in enumerate((x, x + l[0], x + sum(l))): J[f'{f}_0{i + 1}_{s}'] = P(o[0] + d * r, o[1] - d * r, o[2] + z)
    for i, (r, z, q) in enumerate(((.022, .028, .012), (.050, .056, .020), (.074, .074, .026))): J[f'thumb_0{i + 1}_{s}'] = P(o[0] + d * r - d * q, o[1] - d * r - d * q, o[2] + z)
half(1); half(-1)
json.dump(dict(note='Rest pose of the common body: metres, y up, facing +z, his left is +x. Joints only; bones may have any turn of their own.', height=1.75, joints=J), open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'skeleton.json'), 'w'), indent=0)
