import {weatherForCoordinates} from '../backend/src/recommendations.ts';
const cities={Bengaluru:[12.9716,77.5946],Mumbai:[19.076,72.8777],Delhi:[28.6139,77.209],Hyderabad:[17.385,78.4867],Chennai:[13.0827,80.2707],Pune:[18.5204,73.8567]};
const results=[];
for(const [city,[lat,lng]] of Object.entries(cities)){const value=await weatherForCoordinates(lat,lng);results.push({city,ok:!!value,temperatureC:value?.temperatureC??null,code:value?.code??null,label:value?.label??null});}
console.log(JSON.stringify({checkedAt:new Date().toISOString(),results},null,2));
if(results.some(r=>!r.ok))process.exitCode=1;
