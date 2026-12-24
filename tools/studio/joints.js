// Project the actual posed bones onto a canvas. No lighting or shader warmup.
import * as THREE from 'three/webgpu';
import {makeHero} from '../../src/hero.js';
import {loadMoves,useMoves} from '../../src/hero_moves.js';
import {poseMan} from '../hero/kit_poses.js';
import {jointRenderer} from './project.js';
const M=await loadMoves();
useMoves(M);
const who=new URLSearchParams(location.search).get('who');
const h=await makeHero(who), camera=new THREE.PerspectiveCamera(30,innerWidth/innerHeight,.05,2500);
const renderer=jointRenderer(camera,[h]);
const scene=new THREE.Scene();
scene.add(h.root);
window.kit={THREE,h,renderer,camera,scene,sun:new THREE.DirectionalLight(),joints:true,
  pose:(name,time)=>poseMan(THREE,h,M,name,time),
  look(eye,to){camera.position.fromArray(eye);camera.lookAt(...to);camera.updateProjectionMatrix();}};
