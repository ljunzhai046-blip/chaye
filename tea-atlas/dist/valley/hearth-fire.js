import * as THREE from 'three';

// The plane sits lengthwise across the mouth, immediately above the burning billet.
export function createHearthFire(room,name,logPosition,yaw,width,height){
  const hearth=new THREE.Group();
  hearth.name='hearth-'+name;
  hearth.position.copy(logPosition);
  hearth.rotation.y=yaw;
  hearth.translateZ(-width*.22);
  room.add(hearth);
  const time={value:0};
  const fire=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vUv;uniform float time;
      void main(){
        float x=vUv.x*2.-1., y=vUv.y;
        float flame=0., core=0.;
        for(int i=0;i<5;i++){
          float k=float(i);
          float h=.44+.24*cos(k*1.5)+.11*sin(6.*time+k*2.)+.08*sin(11.*time+k);
          float rise=y/h;
          float center=(k-2.)*.32+rise*rise*(.11*sin(time*6.-rise*4.+k)+.05*cos(9.*time+k));
          float width=(.19+.05*sin(k+time*5.))*pow(max(1.-rise,0.),.55);
          float plume=(1.-smoothstep(width*.55,width+.035,abs(x-center)))*(1.-smoothstep(.89,1.,rise));
          flame=max(flame,plume);
          core=max(core,plume*(1.-smoothstep(.13,.68,rise))*(1.-smoothstep(.02,.14,abs(x-center))));
        }
        float ember=exp(-7.*abs(y-.12)-2.*x*x);
        float alpha=max(flame,ember*.62)*smoothstep(.0,.10,y);
        vec3 color=mix(vec3(1.,.11,.008),vec3(1.,.79,.20),max(core,ember*.50));
        gl_FragColor=vec4(color,alpha);
        #include <colorspace_fragment>
      }`
  }));
  fire.position.y=height*.52;
  hearth.add(fire);
  const light=new THREE.PointLight(0xff8b39,1,width*4,2);
  light.position.set(0,height*.38,width*.50);
  hearth.add(light);
  hearth.visible=false;
  hearth.userData.flicker=t=>{
    time.value=t;
    light.intensity=1.1+.15*Math.sin(t*9)+.10*Math.sin(t*14.3);
  };
  return hearth;
}
