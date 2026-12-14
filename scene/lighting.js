import * as T from './three.js';
import {RoomEnvironment} from './three.js';

export function lighting(renderer){
 renderer.outputColorSpace=T.SRGBColorSpace;
 // Let warm brass roll off gently before clipping. Painted windows, skies and
 // unlit glow cards are already display-referred and opt out of tone mapping.
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=.87;
 const pm=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
 const env=pm.fromScene(room,.035);
 room.dispose();pm.dispose();
 function scene(){
  const s=new T.Scene();s.environment=env.texture;s.environmentIntensity=.38;
  const sun=new T.DirectionalLight(0xffe6be,2.1),rim=new T.DirectionalLight(0xadcaff,1.58);
  sun.position.set(-3,5,6);rim.position.set(3,3,-4);
  s.add(sun,rim,new T.HemisphereLight(0xfff4e3,0xb692aa,1.58));return s;
 }
 scene.dispose=()=>env.dispose();
 return scene;
}
