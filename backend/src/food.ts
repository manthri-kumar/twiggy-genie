export function foodKey(name:string,veg:string){return name.toLowerCase().replace(/\([^)]*\)/g,'').replace(/\b(regular|large|special|combo)\b/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim()+'|'+veg;}
export function foodCategory(name:string,cuisine=''){
  const n=name.toLowerCase();
  if(/biryani|biriyani/.test(n))return 'Biryani';
  if(/dosa|uttapam/.test(n))return 'Dosa';
  if(/paneer/.test(n))return 'Paneer';
  if(/idli|poha|upma|paratha|omelette/.test(n))return 'Breakfast';
  if(/thali/.test(n))return 'Thali';
  if(/jamun|rasgulla|halwa|ice cream|brownie|cake|kheer|dessert/.test(n))return 'Desserts';
  if(/lassi|tea|coffee|juice|shake|lemonade/.test(n))return 'Beverages';
  if(/chaat|samosa|pav|vada|pakora|roll/.test(n))return 'Snacks';
  if(/fried rice|noodle|manchurian|kung pao|chinese/.test(n+' '+cuisine.toLowerCase()))return 'Chinese';
  return cuisine||'Other meals';
}
export function imageRelevant(title:string,name:string,veg:string){
  const t=title.toLowerCase().replace(/[^a-z ]/g,' ');
  if(veg==='veg'&&/\b(?:non\s*veg(?:etarian)?|nonvegetarian)\b/.test(t))return false;
  if(veg==='veg'&&/\b(chicken|mutton|beef|pork|fish|prawn|shrimp|egg|meat|lamb|bacon)\b/.test(t))return false;
  if(veg==='egg'&&/\b(chicken|mutton|beef|pork|fish|prawn|shrimp|meat|lamb|bacon)\b/.test(t))return false;
  const words=foodKey(name,veg).split('|')[0].split(' ').filter(w=>w.length>2);
  return words.length>0&&words.every(w=>t.includes(w));
}
export function plainMetadata(value:string){return value.replace(/<[^>]*>/g,' ').replace(/&(?:amp|quot|lt|gt|nbsp);/g,' ').replace(/\s+/g,' ').trim().slice(0,400);}
export function permittedLicense(name:string,url:string){return /^(CC0|Public domain|CC BY(?:-SA)? [1-4]\.0)$/i.test(name)&&(/^https:\/\/creativecommons.org\//.test(url)||/public domain/i.test(name));}
