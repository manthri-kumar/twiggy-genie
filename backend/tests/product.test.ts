import {describe,it,expect} from 'vitest';
import {foodKey,foodCategory,imageRelevant,permittedLicense,plainMetadata} from '../src/food.js';

import {currentProfile,deliveryCity,inIndiaBounds} from '../src/domain.js';
import verifiedPhotos from '../src/photo-catalogue.json' with {type:'json'};
describe('food metadata and location fallback',()=>{
 it('accepts Indian locations while deriving only official delivery service areas',()=>{
  const locations=[['Visakhapatnam',17.6868,83.2185,null],['Vijayawada',16.5062,80.648,null],['Hyderabad',17.385,78.4867,'Hyderabad'],['Bengaluru',12.9716,77.5946,'Bengaluru'],['New Delhi',28.6139,77.209,'Delhi'],['Tenali',16.242,80.64,null]] as const;
  for(const [city,lat,lng,service] of locations){expect(inIndiaBounds(lat,lng)).toBe(true);expect(deliveryCity({city,lat,lng,countryCode:'IN'})).toBe(service);}
  expect(deliveryCity({city:'Hyderabad',lat:17.6868,lng:83.2185})).toBeNull();
  expect(deliveryCity({city:'Bengaluru',lat:null,lng:null})).toBe('Bengaluru');
 });
 it('normalizes portion variants while retaining dietary identity',()=>{
  expect(foodKey('Paneer (Large) Special','veg')).toBe(foodKey('Paneer','veg'));
  expect(foodKey('Biryani','veg')).not.toBe(foodKey('Biryani','nonveg'));
  expect(foodCategory('Masala Dosa')).toBe('Dosa');
 });
 it('rejects misleading meat photographs and unknown licenses',()=>{
  expect(imageRelevant('File:Non-Veg Thali.jpg','Veg Thali','veg')).toBe(false);
  expect(imageRelevant('File:Chicken biryani.jpg','Biryani','veg')).toBe(false);
  expect(imageRelevant('File:Paneer butter masala.jpg','Paneer Butter Masala','veg')).toBe(true);
  expect(imageRelevant('File:Chicken curry.jpg','Paneer Butter Masala','veg')).toBe(false);
  expect(permittedLicense('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/')).toBe(true);
  expect(permittedLicense('All rights reserved','https://example.com')).toBe(false);
  expect(plainMetadata('<script>bad</script><b>Artist</b>')).not.toContain('<');
 });
 it('retains individual license evidence for every bundled metadata entry',()=>{
  expect(Object.keys(verifiedPhotos).length).toBeGreaterThan(20);
  for(const p of Object.values(verifiedPhotos)){
   expect(permittedLicense(p.license,p.licenseUrl)).toBe(true);
   expect(p.creator).toBeTruthy();expect(p.sourceUrl.startsWith('https://commons.wikimedia.org/')).toBe(true);
   expect(p.url.startsWith('https://upload.wikimedia.org/')).toBe(true);expect(Date.parse(p.verifiedAt)).not.toBeNaN();
  }
 });
 it('returns an explicit deterministic fallback with no invented road geometry',async()=>{
  process.env.MONGODB_URI='mongodb://127.0.0.1/test';process.env.JWT_SECRET='product-test-secret-at-least-32-characters';
  const {approximateRoute}=await import('../src/maps.js');
  const r=approximateRoute({lat:12.9716,lng:77.5946},{lat:12.9816,lng:77.6046});
  expect(r.source).toBe('approximate');expect(r.polyline).toBeNull();expect(r.distanceKm).toBeGreaterThan(0);expect(r.travelMinutes).toBeGreaterThan(0);
 });
 it('does not expose expired map-derived profile content',()=>{
  const p=currentProfile({city:'Bengaluru',address:'Expired address',lat:12,lng:77,placeId:'old',locationExpiresAt:'2020-01-01T00:00:00.000Z'} as any);
  expect(p.lat).toBeNull();expect(p.address).toBe('');expect(p.placeId).toBeUndefined();
 });
});
