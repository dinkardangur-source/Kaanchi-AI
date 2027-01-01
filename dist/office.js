// Lightweight, browser-native Office Open XML package builder. All cells are text,
// not formulas, so dictated input cannot create an executable spreadsheet formula.
const encoder=new TextEncoder();
const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(a){let c=0xffffffff;for(const b of a)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function bytes(...chunks){const out=new Uint8Array(chunks.reduce((s,a)=>s+a.length,0));let p=0;for(const c of chunks){out.set(c,p);p+=c.length;}return out;}
function record(size,fill){const a=new Uint8Array(size),v=new DataView(a.buffer);fill((p,n)=>v.setUint16(p,n,true),(p,n)=>v.setUint32(p,n,true));return a;}
function zip(files){
 const locals=[],central=[];let offset=0;
 for(const [name,body] of Object.entries(files)){
  const filename=encoder.encode(name),data=encoder.encode(body),crc=crc32(data);
  const lh=record(30,(u16,u32)=>{u32(0,0x04034b50);u16(4,20);u16(6,0x800);u16(8,0);u32(14,crc);u32(18,data.length);u32(22,data.length);u16(26,filename.length);});
  const ch=record(46,(u16,u32)=>{u32(0,0x02014b50);u16(4,20);u16(6,20);u16(8,0x800);u16(10,0);u32(16,crc);u32(20,data.length);u32(24,data.length);u16(28,filename.length);u32(42,offset);});
  locals.push(lh,filename,data);central.push(ch,filename);offset+=lh.length+filename.length+data.length;
 }
 const directory=bytes(...central);const n=Object.keys(files).length;
 const end=record(22,(u16,u32)=>{u32(0,0x06054b50);u16(8,n);u16(10,n);u32(12,directory.length);u32(16,offset);});
 return bytes(...locals,directory,end);
}
const rels=(target)=>head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="'+target+'"/></Relationships>';
export const filename=(title,extension)=>((String(title??'').trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/\.+$/,'').slice(0,75))||'Kaanchi')+'.'+extension;
export function makeWord(title,body){
 const paragraphs=[String(title??'').trim(),...String(body??'').split(/\r?\n/)].map((line,i)=>'<w:p><w:r>'+(i===0?'<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>':'')+'<w:t xml:space="preserve">'+xml(line)+'</w:t></w:r></w:p>').join('');
 return zip({
 '[Content_Types].xml':head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 '_rels/.rels':rels('word/document.xml'),
 'word/document.xml':head+'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+paragraphs+'<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>'
 });
}
export function parseCSV(text){
 const s=String(text??'');let rows=[],row=[],field='',quoted=false;
 for(let i=0;i<s.length;i++){const c=s[i];if(quoted){if(c==='"'&&s[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;}else if(c==='"'&&!field)quoted=true;else if(c===','){row.push(field);field='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}else field+=c;}
 if(quoted)throw Error('A quoted CSV cell is missing its closing quotation mark.');
 if(field||row.length||!rows.length){row.push(field);rows.push(row);}
 if(rows.length>500||rows.some(r=>r.length>50))throw Error('Use no more than 500 rows and 50 columns.');
 return rows;
}
function columnName(n){let s='';for(n++;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
export function makeExcel(csv){
 const rows=parseCSV(csv);
 const sheet=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((c,j)=>'<c r="'+columnName(j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(c)+'</t></is></c>').join('')+'</row>').join('');
 return zip({
 '[Content_Types].xml':head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':rels('xl/workbook.xml'),
 'xl/workbook.xml':head+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 'xl/worksheets/sheet1.xml':head+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+sheet+'</sheetData></worksheet>'
 });
}
