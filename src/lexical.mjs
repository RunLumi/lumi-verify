// Mask comments and string literals for languages without a dedicated lexer.
// Line and column positions are kept, so a changed line number still indexes
// the masked text. This is a lexical filter, not a parser: when a literal
// cannot be closed it stays visible as code, which can only add review noise.
const UNCLOSED=-2;
const lineEnd=(text,i)=>{const n=text.indexOf('\n',i);return n<0?text.length:n;};
const charLiteral=/'(?:\\(?:u\{[0-9a-fA-F]{1,6}\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{1,2}|[0-7]{1,3}|.)|[^'\\\r\n])'/y;
const escapeRegExp=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// syntax.literals  functions (text,i) => end index of a literal or comment starting at i,
//                  -1 when none starts there, or UNCLOSED when one starts and never ends
// syntax.block     [open, close, nested] comment delimiters
// syntax.line      line-comment openers; syntax.lineGuard(text,i) can veto one
// syntax.strings   {open, close, escape:'\\'|'double'|null, multiline} in match order
// syntax.heredoc   sticky RegExp whose last capture group is the terminator
// syntax.chars     mask C-style character literals such as 'x' and '\n'
// syntax.codeEscape a backslash outside a literal protects the next character
export function maskNonCode(source,syntax){
  const text=String(source),out=text.split('');
  const {literals=[],block=[],line=[],lineGuard,strings=[],heredoc,chars=false,codeEscape=false}=syntax;
  const mask=(from,to)=>{for(let k=from;k<to;k++){const c=text[k];if(c!=='\n'&&c!=='\r')out[k]=' ';}};
  // A delimiter with no closer before the end of the file has none later
  // either. Remember it, and cap failed lookups, so crafted input stays linear.
  const unclosed=new Set(),pending=[];
  let i=0,lookups=64;
  scan:while(i<text.length){
    const c=text[i];
    if(c==='\n'&&pending.length){
      // Here-document bodies start on the line after the opener. Without a
      // terminator line the opener was something else, such as a shift.
      i++;
      for(const tag of pending.splice(0)){
        if(unclosed.has(tag)||!lookups)continue;
        const terminator=new RegExp('^[ \\t]*'+escapeRegExp(tag)+'(?!\\w)');
        let found=false;
        for(let k=i;k<text.length&&!found;){
          const end=lineEnd(text,k);
          if(terminator.test(text.slice(k,end))){mask(i,end);i=end;found=true;}
          k=end+1;
        }
        if(!found){unclosed.add(tag);lookups--;}
      }
      continue;
    }
    for(const literal of lookups?literals:[]){
      const end=literal(text,i);
      if(end===UNCLOSED)lookups--;
      else if(end>i){mask(i,end);i=end;continue scan;}
    }
    for(const [open,close,nested] of block){
      if(!text.startsWith(open,i))continue;
      let depth=1,k=i+open.length;
      while(k<text.length&&depth){
        if(nested&&text.startsWith(open,k)){depth++;k+=open.length;}
        else if(text.startsWith(close,k)){depth--;k+=close.length;}
        else k++;
      }
      mask(i,k);i=k;continue scan;
    }
    for(const open of line){
      if(!text.startsWith(open,i)||(lineGuard&&!lineGuard(text,i)))continue;
      const end=lineEnd(text,i);mask(i,end);i=end;continue scan;
    }
    for(const s of strings){
      if(!text.startsWith(s.open,i))continue;
      if(unclosed.has(s)){i+=s.open.length;continue scan;}
      const close=s.close??s.open;let k=i+s.open.length,closed=false;
      while(k<text.length){
        if(s.escape==='\\'&&text[k]==='\\'){k+=2;continue;}
        if(text.startsWith(close,k)){
          if(s.escape==='double'&&text.startsWith(close,k+close.length)){k+=2*close.length;continue;}
          k+=close.length;closed=true;break;
        }
        if(!s.multiline&&(text[k]==='\n'||text[k]==='\r'))break;
        k++;
      }
      if(closed){mask(i,k);i=k;}
      else if(s.multiline){unclosed.add(s);i+=s.open.length;}
      else i=k;
      continue scan;
    }
    if(heredoc&&c==='<'){
      heredoc.lastIndex=i;
      const m=heredoc.exec(text);
      if(m){pending.push(m[m.length-1]);i+=m[0].length;continue;}
    }
    if(chars&&c==='\''){
      charLiteral.lastIndex=i;
      const m=charLiteral.exec(text);
      if(m){mask(i,i+m[0].length);i+=m[0].length;continue;}
    }
    i+=codeEscape&&c==='\\'?2:1;
  }
  return out.join('');
}

const boundary=(text,i)=>i===0||!/[\w$]/.test(text[i-1]);
const atLineStart=(text,i)=>i===0||text[i-1]==='\n';
const sticky=(re,text,i)=>{re.lastIndex=i;return re.exec(text);};
const closing=(text,from,close)=>{const n=text.indexOf(close,from);return n<0?UNCLOSED:n+close.length;};

// Rust raw strings: r"…", r#"…"#, br##"…"##.
const rustRawOpen=/b?r(#*)"/y;
export const rustRaw=(text,i)=>{
  if(!boundary(text,i))return -1;
  const m=sticky(rustRawOpen,text,i);
  return m?closing(text,i+m[0].length,'"'+m[1]):-1;
};
// C++ raw strings: R"delimiter(…)delimiter".
const cppRawOpen=/(?:u8|[uUL])?R"([^\s()\\]{0,16})\(/y;
export const cppRaw=(text,i)=>{
  if(!boundary(text,i))return -1;
  const m=sticky(cppRawOpen,text,i);
  return m?closing(text,i+m[0].length,')'+m[1]+'"'):-1;
};
// Swift extended delimiters: #"…"#, ##"""…"""##.
const swiftRawOpen=/(#+)("""|")/y;
export const swiftRaw=(text,i)=>{
  const m=sticky(swiftRawOpen,text,i);
  return m?closing(text,i+m[0].length,m[2]+m[1]):-1;
};
// C# verbatim strings: @"…" and $@"…", where "" is an escaped quote.
const csharpVerbatimOpen=/(?:\$@|@\$|@)"/y;
export const csharpVerbatim=(text,i)=>{
  const m=sticky(csharpVerbatimOpen,text,i);
  if(!m)return -1;
  for(let k=i+m[0].length;k<text.length;k++){
    if(text[k]!=='"')continue;
    if(text[k+1]==='"'){k++;continue;}
    return k+1;
  }
  return UNCLOSED;
};
// Lua long brackets, [[…]] and [==[…]==], as strings and after -- as comments.
const luaLongOpen=/\[(=*)\[/y;
const luaLong=(text,i)=>{
  const m=sticky(luaLongOpen,text,i);
  return m?closing(text,i+m[0].length,']'+m[1]+']'):-1;
};
export const luaLongString=luaLong;
export const luaComment=(text,i)=>{
  if(!text.startsWith('--',i))return -1;
  const long=luaLong(text,i+2);
  return long>0?long:lineEnd(text,i);
};
// Ruby =begin … =end documentation blocks start in column one.
export const rubyBlock=(text,i)=>{
  if(!atLineStart(text,i)||!text.startsWith('=begin',i))return -1;
  const end=text.indexOf('\n=end',i);
  return end<0?UNCLOSED:lineEnd(text,end+1);
};
// A shell # starts a comment only at the start of a word.
export const shellComment=(text,i)=>i===0||/[\s;&|(]/.test(text[i-1]);
// PHP 8 attributes start with #[ and are code.
export const phpComment=(text,i)=>text[i]!=='#'||text[i+1]!=='[';
