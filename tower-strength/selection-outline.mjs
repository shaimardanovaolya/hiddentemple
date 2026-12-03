import {Filter,GlProgram,defaultFilterVert} from 'pixi.js';

// Sample the rendered character alpha, so the rim follows weapons, limbs and
// the current Spine pose rather than the actor's bounding rectangle or shadow.
const fragment=`
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputClamp;
uniform float uFill;
uniform float uWidth;
float alphaAt(vec2 offset){return texture(uTexture,clamp(vTextureCoord+offset,uInputClamp.xy,uInputClamp.zw)).a;}
void main(){
 vec4 base=texture(uTexture,vTextureCoord);
 vec2 d=uInputSize.zw*uWidth;
 float outer=base.a;
 outer=max(outer,alphaAt(vec2(d.x,0.0)));outer=max(outer,alphaAt(vec2(-d.x,0.0)));
 outer=max(outer,alphaAt(vec2(0.0,d.y)));outer=max(outer,alphaAt(vec2(0.0,-d.y)));
 outer=max(outer,alphaAt(d*0.7071));outer=max(outer,alphaAt(-d*0.7071));
 outer=max(outer,alphaAt(vec2(d.x,-d.y)*0.7071));outer=max(outer,alphaAt(vec2(-d.x,d.y)*0.7071));
 float rim=max(0.0,outer-base.a);
 finalColor=vec4(mix(base.rgb,vec3(base.a),uFill)+vec3(rim),base.a+rim);
}`;
export function setSelectedSilhouette(actor,selected,fill=.72){
 const visual=actor.spine||actor.sprite;if(!visual)return;
 if(selected){
  actor.selectionFilter??=new Filter({glProgram:GlProgram.from({vertex:defaultFilterVert,fragment,name:'enemy-silhouette-selection'}),padding:4,resources:{selectionUniforms:{uFill:{value:fill,type:'f32'},uWidth:{value:2.2,type:'f32'}}}});
  actor.selectionFilter.resources.selectionUniforms.uniforms.uFill=fill;
 }
 if(actor.selectionActive!==selected){visual.filters=selected?[actor.selectionFilter]:null;actor.selectionActive=selected;}
}
