import {puzzlePlan,traceRail} from '../src/living/puzzles.js';
export async function solvePuzzle(page,kind,variant=0){
  const board=page.locator('.wpz-'+kind+':visible');
  await board.waitFor({state:'visible',timeout:12000});
  const touch=await page.evaluate(()=>('ontouchstart' in window)||matchMedia('(pointer: coarse)').matches);
  async function tap(k){
    const b=board.locator('[data-wpz="'+k+'"]');
    if(touch){await b.tap({timeout:7500});}else{await b.click({timeout:7500});}
  }
  const plan=puzzlePlan(kind,variant);
  if(kind==='tracks')await tap(plan.lanes.indexOf(plan.target));
  if(kind==='song')for(const i of plan.notes)await tap(i);
  if(kind==='bridge'||kind==='cargo'){
    for(let i=0;i<plan.order.length;i++){
      await tap('p'+i);
      await tap('s'+plan.slots.indexOf(plan.order[i]));
    }
  }
  if(kind==='wire'){
    for(const i of plan.route){
      while(!traceRail(plan).won&&plan.tiles[i]!==plan.solved[i]){
        await tap(i);
        const v=plan.tiles[i];plan.tiles[i]=v<4?(v+1)%4:4+(v+1)%2;
      }
    }
  }
  await page.waitForTimeout(490);
}
