// Refresh a small licensed metadata index, never image binaries or official IDs.
import {readFile,writeFile} from 'node:fs/promises';
process.env.MONGODB_URI??='mongodb://127.0.0.1/metadata-only';process.env.JWT_SECRET??='metadata-refresh-no-login-secret-value';
const {findPhoto}=await import('../backend/src/images.ts');
const {foodKey}=await import('../backend/src/food.ts');
const variants={veg:['Masala Dosa','Mysore Masala Dosa','Medu Vada','Idli Sambar','Rava Upma','Paneer Butter Masala','Palak Paneer','Kadai Paneer','Dal Makhani','Chole Bhature','Pav Bhaji','Vada Pav','Bhel Puri','Pani Puri','Dabeli','Veg Thali','Veg Dum Biryani','Paneer Biryani','Veg Hakka Noodles','Veg Manchurian','Schezwan Fried Rice','Chilli Paneer','Fruit Custard','Gulab Jamun','Rasmalai','Lemon Rice','Quinoa Salad','Sprouts Chaat','Millet Khichdi','Paneer Tikka Salad'],egg:['Egg Biryani','Chocolate Brownie'],nonveg:['Hyderabadi Chicken Biryani','Mutton Biryani','Fish Fry','Prawn Curry','Crab Masala','Chettinad Chicken','Chicken Kathi Roll','Kung Pao Chicken','Grilled Chicken Bowl']};
const entries=JSON.parse(await readFile('backend/src/photo-catalogue.json','utf8').catch(()=>'{}'));
for(const [veg,names] of Object.entries(variants))for(const name of names){
 if(entries[foodKey(name,veg)]&&Date.now()-Date.parse(entries[foodKey(name,veg)].verifiedAt)<86400000)continue;
 try{const photo=await findPhoto(name,veg);if(photo){entries[foodKey(name,veg)]={...photo,verifiedAt:new Date().toISOString()};console.log('VERIFIED',name,photo.license);}else console.log('NO VERIFIED MATCH',name);}catch(e){console.log('UNAVAILABLE',name,e.name);}
 await new Promise(r=>setTimeout(r,400));
}
await writeFile('backend/src/photo-catalogue.json',JSON.stringify(entries,null,2)+'\n');
console.log('Verified metadata entries:',Object.keys(entries).length);
