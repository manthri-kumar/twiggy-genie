import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {compatible,distanceKm,eta,statusAt,normalize,type Dish,type Profile,type Restaurant} from '../src/domain.js';
const dish:Dish={id:'D',restaurant_id:'R',name:'Test',veg_type:'veg',jain_friendly:true,spice_level:3,allergens:['dairy'],price:100,prep_minutes:10,rating:4};
const p:Profile={name:'Test',email:'a@example.com',address:'Address',city:'Bengaluru',lat:12.9716,lng:77.5946,diet:'veg',allergens:['milk'],budget:500};
describe('deterministic rules',()=>{
  it('maps actual diet categories and allergen aliases',()=>{
    expect(normalize('Peanuts')).toBe('peanut');
    expect(compatible(dish,p)).toBe(false);
    expect(compatible({...dish,allergens:[]},p)).toBe(true);
    expect(compatible({...dish,veg_type:'nonveg',allergens:[]},p)).toBe(false);
    expect(compatible({...dish,allergens:[],jain_friendly:false},{diet:'jain',allergens:[]})).toBe(false);
    expect(compatible({...dish,veg_type:'egg',allergens:[]},{diet:'eggetarian',allergens:[]})).toBe(true);
    expect(compatible({...dish,veg_type:'egg',allergens:[]},{diet:'veg',allergens:[]})).toBe(false);
  });
  it('calculates distance, prep and persistent time stages',()=>{
    const r={lat:p.lat!,lng:p.lng!} as Restaurant;
    expect(distanceKm(r.lat,r.lng,r.lat,r.lng)).toBe(0);
    expect(eta(r,[dish,{...dish,prep_minutes:20}],p,20)).toBe(20);
    expect(statusAt(1000,121000,60)).toBe('PREPARING');
    expect(statusAt(1000,900000,60)).toBe('DELIVERED');
  });
  it('preserves the official dataset relationships and IDs',()=>{
    const base=new URL('../../data/twiggy_genie_v1/',import.meta.url);
    const rs=JSON.parse(readFileSync(new URL('restaurants.json',base),'utf8')) as Restaurant[];
    const ds=JSON.parse(readFileSync(new URL('dishes.json',base),'utf8')) as Dish[];
    const ids=new Set(rs.map(r=>r.id));
    expect(rs).toHaveLength(120);expect(ds).toHaveLength(3000);
    expect(ids.has('R001')).toBe(true);expect(ds.some(d=>d.id==='D0001')).toBe(true);
    expect(ds.every(d=>ids.has(d.restaurant_id))).toBe(true);
  });
});

