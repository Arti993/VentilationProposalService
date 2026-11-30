import { afterEach, expect, it, vi } from "vitest";
const state=vi.hoisted(()=>({embedding:false,queries:[] as Array<{sql:string;params:unknown[]}>}));
vi.mock("pg",()=>({default:{Client:class {
 on(){} async connect(){} async end(){}
 async query(sql:string,params:unknown[]){
   state.queries.push({sql,params});
   for(const m of sql.matchAll(/\$(\d+)/g)) if(Number(m[1])>params.length)throw new Error('Unbound SQL parameter');
   if(sql.startsWith('select'))return {rows:[{n:state.embedding?0:1}]};
   expect(sql).toContain('id = $4');
   if(params[0]==='org-a' && params[3]===2 && !state.embedding){state.embedding=true;return {rowCount:1};}
   return {rowCount:0};
 }
}}}));
import { writeVectors,countUnindexed } from "./vectorWriter";
afterEach(()=>{vi.unstubAllEnvs();state.embedding=false;state.queries=[];});
it("does not write an old embedding into a replacement row sharing its item code",async()=>{
 vi.stubEnv('DATABASE_URL','postgres://test:test@localhost/test');
 expect(await countUnindexed('org-a')).toBe(1);
 expect((await writeVectors('org-a',[{code:'p0',rowId:1,vector:[0,1]}])).written).toBe(0);
 expect(await countUnindexed('org-a')).toBe(1);
 expect((await writeVectors('org-a',[{code:'p0',rowId:2,vector:[0,1]}])).written).toBe(1);
 expect(await countUnindexed('org-a')).toBe(0);
});
