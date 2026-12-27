// Regenerate the small initial batch whenever the base catalog changes.
import {readFile,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
const read=async path=>JSON.parse(await readFile(new URL(path,root),"utf8"));
const titles=await read("films.json");
const popular=new Set((await read("tests/popular.json")).map(([, ,title,year])=>title+"|"+year));
const initial=titles.filter((f,i)=>i<500 || f.episodes || popular.has(f.title+"|"+f.year));
await writeFile(new URL("preview.json",root),"[\n"+initial.map(f=>JSON.stringify(f)).join(",\n")+"\n]\n");
