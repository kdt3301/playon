import { centerMapFiles } from '../Data/centerMapFiles.js';
export function attachCenterMap(center,assets) {
 const target=centerMapFiles[center.id];
 if(!target)return center;
 const url=center.address===target.address?assets[`../Assets/CenterMaps/${target.fileName}`]:null;
 return {...center,staticMapFile:target.fileName,staticMapImage:typeof url==='string'?url:null,staticMapAddress:target.address};
}
