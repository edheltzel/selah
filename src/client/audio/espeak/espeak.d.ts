type Espeak={
  ccall(name:'phonemes',returns:'number',types:['string','string'],values:[text:string,voice:'en'|'en-us']):number
  UTF8ToString(pointer:number):string
  _free(pointer:number):void
}
export default function espeak():Promise<Espeak>
