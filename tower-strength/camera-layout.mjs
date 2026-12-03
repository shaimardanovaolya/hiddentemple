export const landscape=size=>size.width>size.height;
export function normalZoom(size){return landscape(size)?Math.min(1.18,size.width/650,(size.height-80)/280):Math.min(1.13,size.width/560,(size.height-85)/460);}
export function bossHeight(size){return landscape(size)?420:660;}
export function bossZoom(size,overview=false){return Math.min(normalZoom(size),size.width/(overview?1350:1000),(size.height-92)/(bossHeight(size)+80));}
export function storyZoom(size){return Math.min(normalZoom(size),size.width/600,(size.height-90)/330);}
export function edgePan(pointer,size){const band=40;return{x:pointer.x<band?-(band-pointer.x)/band:pointer.x>size.width-band?(pointer.x-(size.width-band))/band:0,y:pointer.y<100?-(100-pointer.y)/40:pointer.y>size.height-band?(pointer.y-(size.height-band))/band:0};}
