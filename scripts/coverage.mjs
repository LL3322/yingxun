// Run with Node. Reads the bundled catalogs, without contacting any platform.
import {readFile} from "node:fs/promises";
import {parseCatalog,parseSupplement,searchMovies} from "../catalog.js";
import {builtin,filterMovies} from "../library.js";

const read=async path=>JSON.parse(await readFile(new URL("../"+path,import.meta.url),"utf8"));
const works=[...builtin,...parseCatalog(await read("films.json"))];
for(const path of ["world.json","extra.json"]){
  for(const f of parseSupplement(await read(path)))works.push(f);
}
const offers=filterMovies(works,{access:"offers"});
const names=["free","public","partial","regional","library"];
const select=(rows,access)=>filterMovies(rows,{access}).length;
const priority=f=>names.find(k=>f.urls.some(u=>u.access===k));
function tally(rows,key){
  const out=Object.create(null);
  for(const row of rows){
    const k=key(row);
    out[k]=(out[k]||0)+1;
  }
  return out;
}
const links=offers.flatMap(f=>f.urls.filter(u=>u.access));
const popular=await read("tests/popular.json");
const observations=popular.map(([,group,title,year,type,previous])=>{
  const match=searchMovies(offers,title+" "+year).find(f=>
    f.title===title && f.year===year && f.type===type);
  return {title,group,previous,category:match?priority(match):"none"};
});
console.log(JSON.stringify({
  works:works.length,offers:offers.length,direct:select(works,"direct"),
  domestic:select(offers,"domestic"),nonLibrary:select(offers,"watch"),outboundLinks:links.length,
  episodes:links.reduce((n,u)=>n+(u.parts?.length||0),0),
  byType:tally(offers,f=>f.type),
  overlapping:Object.fromEntries(names.map(k=>[k,select(offers,k)])),
  byPriority:tally(offers,priority),
  providerLinks:tally(links,u=>u.name),
  popular:{tested:observations.length,previous:observations.filter(o=>o.previous).length,
    byPriority:tally(observations,o=>o.category),
    lost:observations.filter(o=>o.previous && o.category==="none").map(o=>o.title)}
},null,2));
