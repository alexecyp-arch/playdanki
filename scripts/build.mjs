import {selectGermanWords,germanFrequencyAudit} from './select-german-words.mjs';
import {germanStoryCards} from './build-german-story.mjs';
import {germanStoryTwoCards,germanStoryTwoAudit,germanExtraFrequency} from './build-german-story2.mjs';
import {codingCards} from './build-coding1000.mjs';
import fs from 'node:fs/promises';
import {sentenceQuiz,factQuiz} from './quiz-distractors.mjs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {atlasVersion} from './build-atlas.mjs';
import './build-economics.mjs';
import './build-german-sentences.mjs';
import './build-programming.mjs';
import './build-quant.mjs';
import {triviaInfo} from './build-trivia.mjs';
import {frenchWords,frenchSentences} from './build-french.mjs';
import {languageInfo} from './build-languages.mjs';
const root=new URL('../',import.meta.url);
const runtimeFiles=['chrome-shortcuts.mjs','chrome-shortcuts.css','sleep-tracker/bootstrap.js','sleep-tracker/index.html','day-animal.js','day-animal.css','quiz.js','temponotes/runtime.js','atlas-navigation.js','cursor.css','temponotes/style.css','temponotes/navigation.css','german-voice.js','answer-voice.js','theme.js','theme.css','autumn-main.css','analytics.js','analytics-config.json','digit-span/best-score.mjs','digit-span/index.html','digit-span/style.css','digit-span/game.js','digit-span/model.mjs','account.js','cloud-state.mjs','private-routes.js','timebox-navigation.js','timebox/hub-ui.js','timebox/index.html','timebox/bootstrap.js','timebox/style.css','app.js','arithmetic.html','arithmetic-theme.css','card-navigation.js','game-months.js','game-months.css','books-read/index.html','books-read/bootstrap.js','books-read/style.css','books-read/catalog.mjs','sections.js','programming.js','quant.js','study.css',...['day-timer.mjs','day-timer-ui.js','calendar-store.mjs','weather.mjs','daily-notes.mjs','calendar.mjs','bootstrap.js','confirm-delete.js','locked-crypto.mjs','locked-store.mjs','locked-ui.js','locked-order.mjs','timebox-model.mjs','timebox-store.mjs','timebox-ui.js','ui.js','fortuna.js','notes-store.mjs','eternal-ui.js','eternal.mjs','note-order.mjs','selection.mjs','cloud-selection.mjs','private-page-navigation.js','autumn.js','autumn.css','autumn-leaf.svg','autumn-oak.svg','autumn-birch.svg','season-snow.svg','season-flower.svg'].map(f=>'temponotes/'+f),...['sleep.mjs','sleep-ui.js','monthly-counts.mjs','protein-tracker.mjs','calories.mjs','bootstrap.js','store.mjs','model.mjs','chart.mjs','style.css','index.html'].map(f=>'weight-tracker/'+f)];
const runtimeVersion=createHash('sha256').update((await Promise.all(runtimeFiles.map(f=>fs.readFile(new URL('src/'+f,root),'utf8')))).join('\n')+atlasVersion).digest('hex').slice(0,12);
let html=await fs.readFile(new URL('src/index.html',root),'utf8');
const css=await fs.readFile(new URL('src/style.css',root),'utf8');
const js=await fs.readFile(new URL('src/quiz.js',root),'utf8')+'\n'+await fs.readFile(new URL('src/app.js',root),'utf8');
const germanVoice=await fs.readFile(new URL('src/german-voice.js',root),'utf8');
const cardNavigation=await fs.readFile(new URL('src/card-navigation.js',root),'utf8');
const sections=(await fs.readFile(new URL('src/sections.js',root),'utf8')).replaceAll('SHORTCUT_RELEASE',runtimeVersion).replaceAll("'digit-span/index.html'","'digit-span/index.html?v="+runtimeVersion+"'").replace(/'(arithmetic|programming|quant)\.html'/g,"'$1.html?v="+runtimeVersion+"'");
const cursorCss=await fs.readFile(new URL('src/cursor.css',root),'utf8');
const studyCss=await fs.readFile(new URL('src/study.css',root),'utf8');
const supportCss=await fs.readFile(new URL('src/support.css',root),'utf8'),supportJs=await fs.readFile(new URL('src/support.js',root),'utf8'),supportConfig=JSON.parse(await fs.readFile(new URL('src/support-config.json',root),'utf8'));
const accountCss=await fs.readFile(new URL('src/account.css',root),'utf8'),authConfig=JSON.parse(await fs.readFile(new URL('src/auth-config.json',root),'utf8'));
if(authConfig.enabled&&(!authConfig.firebase?.apiKey||!authConfig.firebase?.projectId||!authConfig.firebase?.authDomain||!authConfig.firebase?.appId))throw Error('Firebase public web configuration is incomplete');
if(supportConfig.currency!=='USD')throw Error('Support amounts are denominated in USD');
const validPayment=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&(u.hostname==='revolut.me'||u.hostname==='revolut.com'||u.hostname.endsWith('.revolut.com'))}catch{return false}};
if(supportConfig.preview)throw Error('Do not publish a payment preview configuration');
if(supportConfig.enabled&&['2','5','10','100'].some(amount=>!validPayment(supportConfig.amountUrls?.[amount]||supportConfig.genericUrl)))throw Error('Connect valid Revolut links for all support amounts before enabling');
const schedule=await fs.readFile(new URL('src/kana-schedule.js',root),'utf8');
const arithmetic=await fs.readFile(new URL('src/arithmetic.html',root),'utf8');
const arithmeticTheme=await fs.readFile(new URL('src/arithmetic-theme.css',root),'utf8');
const words=await fs.readFile(new URL('src/words.json',root),'utf8');
const entries=JSON.parse(words);
if(entries.length!==5000||new Set(entries.map(w=>w[0].toLocaleLowerCase('de-DE'))).size!==5000)throw new Error('The deck must contain exactly 5000 distinct German words');
const sentences=await fs.readFile(new URL('src/sentences.json',root),'utf8');
const sentenceEntries=JSON.parse(sentences);
const sentenceKey=s=>s.toLocaleLowerCase('de-DE').replace(/[^\p{L}\p{N}\s]/gu,'').trim();
if(sentenceEntries.length!==1750||new Set(sentenceEntries.map(s=>sentenceKey(s[0]))).size!==1750)throw new Error('The sentence deck must contain exactly 1750 distinct German sentences');
if(sentenceEntries.some((s,i)=>s.length!==4||!s.slice(0,3).every(t=>typeof t==='string'&&t.trim())||sentenceKey(s[1])===sentenceKey(s[2])||!Number.isInteger(s[3])||(i<1000?s[3]<1:s[3]!==0)||(i&&sentenceEntries[i-1][3]<s[3])))throw new Error('Each sentence needs two different choices; original corpus frequencies descend and unranked additions use zero');
const kana=await fs.readFile(new URL('src/kana.json',root),'utf8'),kanaEntries=JSON.parse(kana);
const hiragana='あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';
const katakana='アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン';
if(kanaEntries.length!==92||new Set(kanaEntries.map(c=>c[0])).size!==92||kanaEntries.filter(c=>c[3]==='hiragana').map(c=>c[0]).join('')!==hiragana||kanaEntries.filter(c=>c[3]==='katakana').map(c=>c[0]).join('')!==katakana||kanaEntries.some(c=>!c[1]||!Number.isSafeInteger(c[2])||c[2]<0||!Array.isArray(c[4])))throw new Error('Expected 46 basic Hiragana and 46 basic Katakana with sounds and observed frequency counts');
const kanji=await fs.readFile(new URL('src/kanji.json',root),'utf8'),kanjiEntries=JSON.parse(kanji);
const economics=await fs.readFile(new URL('src/economics.json',root),'utf8'),economicsEntries=JSON.parse(economics);
const economicsKey=s=>s.toLowerCase().replace(/\s+/g,' ').trim();
if(economicsEntries.length!==3500||new Set(economicsEntries.map(c=>economicsKey(c[0]))).size!==3500||economicsEntries.some((c,i)=>c.length!==6||!c.slice(0,3).every(t=>typeof t==='string'&&t.trim())||economicsKey(c[1])===economicsKey(c[2])||!Number.isInteger(c[3])||(i&&economicsEntries[i-1][3]>c[3])||!['term','recall','scenario','calculation'].includes(c[4])||!c[5]))throw new Error('Expected 3500 unique Economics items with distinct authored choices in curriculum order');
if(kanjiEntries.length!==2136||new Set(kanjiEntries.map(c=>c[0])).size!==2136||kanjiEntries.some((c,i)=>[...c[0]].length!==1||!c[1]||!Array.isArray(c[3])||!c[3].includes(c[1])||![1,2,3,4,5,6,8].includes(c[4])||!Number.isInteger(c[2])||(i&&kanjiEntries[i-1][2]>c[2])))throw new Error('Expected 2136 unique Jōyō Kanji with valid English meanings in frequency order');
const coreDeckInfo={};
await fs.mkdir(new URL('dist/decks/',root),{recursive:true});
await fs.mkdir(new URL('dist/german/',root),{recursive:true});
for(const [id,data,url] of [['german-word',JSON.stringify(selectGermanWords(entries)),'german/words.json'],['french-word',frenchWords,'french/words.json'],['french-sentence',frenchSentences,'french/sentences.json'],['sentence',JSON.stringify(sentenceQuiz(sentenceEntries.slice(0,500))),'decks/sentences.json'],['german-story',JSON.stringify(germanStoryCards),'german/story.json'],['german-story-2',JSON.stringify(germanStoryTwoCards),'german/story2.json'],['kanji',kanji,'decks/kanji.json'],['economics',JSON.stringify(factQuiz(economicsEntries)),'decks/economics.json'],['coding',JSON.stringify(codingCards),'coding1000/cards.json']]){
 coreDeckInfo[id]={count:JSON.parse(data).length,url,version:createHash('sha256').update(data).digest('hex').slice(0,16)};
 await fs.writeFile(new URL('dist/'+url,root),data);
}
await fs.writeFile(new URL('dist/german/frequency-audit.json',root),JSON.stringify(germanFrequencyAudit(entries)));
await fs.writeFile(new URL('dist/german/extra-frequency.json',root),JSON.stringify(germanExtraFrequency));
await fs.writeFile(new URL('dist/german/story2-audit.json',root),JSON.stringify(germanStoryTwoAudit));
await fs.writeFile(new URL('dist/german/next-1000.csv',root),'GERMAN,ENGLISH\n'+germanExtraFrequency.rows.map(r=>[r.word,r.translation].map(s=>'\"'+s.replaceAll('\"','\"\"')+'\"').join(',')).join('\n'));
html=html.replace('<script defer src="card-navigation.js"></script>',()=>'<script>'+cardNavigation+'</script>').replace('<link rel="stylesheet" href="style.css">','<style>'+css.trim()+'\n'+cursorCss.trim()+'\n'+studyCss.trim()+'\n'+supportCss.trim()+'\n'+accountCss.trim()+'</style>')
 .replace('<script defer src="app.js"></script>','').replace('<script defer src="german-voice.js"></script>','')
 .replace('CORE_DECK_INFO',()=>JSON.stringify(coreDeckInfo))
 .replace('FRENCH_WORD_DATA','[]')
 .replace('FRENCH_SENTENCE_DATA','[]')
 .replace('WORD_DATA',JSON.stringify(selectGermanWords(entries).slice(0,32)).replace(/</g,'\\u003c'))
 .replace('SENTENCE_DATA','[]')
 .replace('KANA_DATA',kana.replace(/</g,'\\u003c'))
 .replace('KANJI_DATA','[]')
 .replace('ECONOMICS_DATA','[]')
 .replace('TRIVIA_INFO',JSON.stringify(triviaInfo))
 .replace('LANGUAGE_INFO',JSON.stringify(languageInfo))
 .replace('SUPPORT_CONFIG',()=>JSON.stringify(supportConfig).replace(/</g,'\\u003c'))
 .replace('AUTH_CONFIG',()=>JSON.stringify(authConfig).replace(/</g,'\\u003c'))
 .replace('</body>',()=>'<script>'+germanVoice.trim()+'</script>\n<script>'+schedule.trim()+'</script>\n<script>'+js.trim()+'</script>\n<script>'+sections.trim()+'</script>\n<script>'+supportJs.trim()+'</script>\n<script defer src="account.js"></script>\n</body>');
await fs.mkdir(new URL('dist/',root),{recursive:true});
await fs.rm(new URL('dist/arithmetic-aim.html',root),{force:true});
html=html.replace('</head>','<style>'+await fs.readFile(new URL('src/autumn-main.css',root),'utf8')+'</style></head>').replace('</body>','<script defer data-danki-main src="temponotes/autumn.js?v='+runtimeVersion+'"></script></body>');
html=html.replace('src="account.js"','src="account.js?v='+runtimeVersion+'"');
html=html.replace('</body>','<script defer src="atlas-navigation.js?v='+runtimeVersion+'"></script></body>');
await fs.writeFile(new URL('dist/atlas-navigation.js',root),(await fs.readFile(new URL('src/atlas-navigation.js',root),'utf8')).replaceAll('ATLAS_RELEASE',atlasVersion));
const privateRoutesTag='<script defer src="/private-routes.js?v='+runtimeVersion+'"></script>';
// Start the shared sign-in and data modules while the page is still parsing.
const calendarRuntime=await fs.readFile(new URL('src/temponotes/runtime.js',root),'utf8');
const firebasePreloads=[...calendarRuntime.matchAll(/from '(https:\/\/www\.gstatic\.com\/firebasejs\/[^']+)'/g)]
 .map(([,url])=>'<link rel="modulepreload" href="'+url+'">').join('');
const addPrivateRoutes=page=>page.replace('</head>',firebasePreloads+privateRoutesTag+'</head>');
html=addPrivateRoutes(html);
await fs.writeFile(new URL('dist/private-routes.js',root),(await fs.readFile(new URL('src/private-routes.js',root),'utf8')).replace('PRIVATE_ROUTES_RELEASE',runtimeVersion));


await fs.writeFile(new URL('dist/timebox-navigation.js',root),(await fs.readFile(new URL('src/timebox-navigation.js',root),'utf8')).replaceAll('TIMEBOX_RELEASE',runtimeVersion));
await fs.mkdir(new URL('dist/timebox/',root),{recursive:true});
for(const name of ['bootstrap.js','hub-ui.js','style.css','index.html']){let source=await fs.readFile(new URL('src/timebox/'+name,root),'utf8');source=source.replace("from './hub-ui.js'","from './hub-ui.js?v="+runtimeVersion+"'").replace('src="../temponotes/autumn.js"','src="../temponotes/autumn.js?v='+runtimeVersion+'"').replace('src="../temponotes/private-page-navigation.js"','src="../temponotes/private-page-navigation.js?v='+runtimeVersion+'"').replace('AUTH_CONFIG',JSON.stringify(authConfig)).replace(/from '(\.\.\/temponotes\/[^']+)'/g,(all,path)=>"from '"+path+'?v='+runtimeVersion+"'").replace('src="bootstrap.js"','src="bootstrap.js?v='+runtimeVersion+'"');await fs.writeFile(new URL('dist/timebox/'+name,root),source);}
await fs.cp(new URL('src/weight-tracker/',root),new URL('dist/weight-tracker/',root),{recursive:true});
for(const name of ['bootstrap.js','store.mjs','chart.mjs','calories.mjs','protein-tracker.mjs','sleep.mjs','sleep-ui.js','monthly-counts.mjs']){const file='weight-tracker/'+name;const source=await fs.readFile(new URL('src/'+file,root),'utf8');await fs.writeFile(new URL('dist/'+file,root),source.replaceAll('PRIVATE_RELEASE',runtimeVersion).replace(/from '(\.\/[^']+\.(?:mjs|js))'/g,(all,path)=>"from '"+path+'?v='+runtimeVersion+"'"));}
const weightHtml=(await fs.readFile(new URL('src/weight-tracker/index.html',root),'utf8')).replace('AUTH_CONFIG',JSON.stringify(authConfig)).replace('href="style.css"','href="style.css?v='+runtimeVersion+'"').replace('src="bootstrap.js"','src="bootstrap.js?v='+runtimeVersion+'"');
await fs.writeFile(new URL('dist/weight-tracker/index.html',root),addPrivateRoutes(weightHtml));
await fs.mkdir(new URL('dist/sleep-tracker/',root),{recursive:true});
const sleepHtml=(await fs.readFile(new URL('src/sleep-tracker/index.html',root),'utf8')).replace('AUTH_CONFIG',JSON.stringify(authConfig)).replace('src="bootstrap.js"','src="bootstrap.js?v='+runtimeVersion+'"');
await fs.writeFile(new URL('dist/sleep-tracker/index.html',root),addPrivateRoutes(sleepHtml));
const sleepBoot=(await fs.readFile(new URL('src/sleep-tracker/bootstrap.js',root),'utf8')).replace("'../weight-tracker/sleep-ui.js'","'../weight-tracker/sleep-ui.js?v="+runtimeVersion+"'");
await fs.writeFile(new URL('dist/sleep-tracker/bootstrap.js',root),sleepBoot);
await fs.cp(new URL('src/digit-span/',root),new URL('dist/digit-span/',root),{recursive:true});
for(const name of ['index.html','game.js']){const file='digit-span/'+name;const source=await fs.readFile(new URL('src/'+file,root),'utf8');await fs.writeFile(new URL('dist/'+file,root),source.replace('href="style.css"','href="style.css?v='+runtimeVersion+'"').replace('src="game.js"','src="game.js?v='+runtimeVersion+'"').replace("'./model.mjs'","'./model.mjs?v="+runtimeVersion+"'").replace("'./best-score.mjs'","'./best-score.mjs?v="+runtimeVersion+"'"));}
await fs.writeFile(new URL('dist/index.html',root),html);
for(const file of ['account.js','cloud-state.mjs','chrome-shortcuts.mjs','chrome-shortcuts.css'])await fs.copyFile(new URL('src/'+file,root),new URL('dist/'+file,root));
await fs.writeFile(new URL('dist/account.js',root),(await fs.readFile(new URL('src/account.js',root),'utf8')).replace("'./cloud-state.mjs'","'./cloud-state.mjs?v="+runtimeVersion+"'"));

await fs.cp(new URL('src/temponotes/',root),new URL('dist/temponotes/',root),{recursive:true,filter:source=>!source.endsWith('.tsx')&&!source.endsWith('background.jpg')});
const notesHtml=(await fs.readFile(new URL('src/temponotes/index.html',root),'utf8'))
 .replace('</head>',['runtime.js','ui.js','notes-store.mjs','calendar-store.mjs']
  .map(file=>'<link rel="modulepreload" href="/temponotes/'+file+'?v='+runtimeVersion+'">').join('')+'</head>')
 .replace('src="./bootstrap.js"','src="./bootstrap.js?v='+runtimeVersion+'"')
 .replace('src="./autumn.js"','src="./autumn.js?v='+runtimeVersion+'"')
 .replace('src="./private-page-navigation.js"','src="./private-page-navigation.js?v='+runtimeVersion+'"');
for(const file of runtimeFiles.filter(f=>f.startsWith('temponotes/'))){const source=await fs.readFile(new URL('src/'+file,root),'utf8');await fs.writeFile(new URL('dist/'+file,root),source.replaceAll('PRIVATE_RELEASE',runtimeVersion).replace(/from '(\.\/[^']+\.(?:mjs|js))'/g,(all,path)=>"from '"+path+'?v='+runtimeVersion+"'"));}
const backgrounds=JSON.parse(await fs.readFile(new URL('src/temponotes/backgrounds.json',root),'utf8'));
if(backgrounds.length!==34||backgrounds.some(p=>!p.desktop||!p.mobile))throw Error('Expected all 34 daily backgrounds');
const retainedBackgrounds=new Set(backgrounds.flatMap(p=>[p.desktop.split('/').at(-1),p.mobile.split('/').at(-1)]));
for(const name of await fs.readdir(new URL('dist/temponotes/backgrounds/',root)))if(/^[0-9]+-(desktop|mobile)-[a-f0-9]+\.webp$/.test(name)&&!retainedBackgrounds.has(name))await fs.rm(new URL('dist/temponotes/backgrounds/'+name,root));
const backgroundScript=(await fs.readFile(new URL('src/temponotes/daily-background.js',root),'utf8')).replace('BACKGROUND_DATA',()=>JSON.stringify(backgrounds));
await fs.writeFile(new URL('dist/temponotes/index.html',root),addPrivateRoutes(notesHtml.replace('DAILY_BACKGROUND_SCRIPT',()=>backgroundScript).replace('AUTH_CONFIG',()=>JSON.stringify(authConfig).replace(/</g,'\\u003c'))));
await fs.writeFile(new URL('dist/arithmetic.html',root),arithmetic.replace('</style>',(await fs.readFile(new URL('src/autumn-main.css',root),'utf8'))+'\n'+arithmeticTheme.trim()+'\n'+cursorCss.trim()+'\n'+studyCss.trim()+'\n</style>').replace('</body>','<script defer data-danki-main src="temponotes/autumn.js?v='+runtimeVersion+'"></script></body>'));
await fs.rm(new URL('dist/credits.txt',root),{force:true});
console.log(JSON.stringify({words:coreDeckInfo["german-word"].count,sentences:coreDeckInfo.sentence.count,frenchWords:coreDeckInfo["french-word"].count,frenchSentences:coreDeckInfo["french-sentence"].count,kana:kanaEntries.length,kanji:kanjiEntries.length,economics:economicsEntries.length,htmlBytes:Buffer.byteLength(html),compressedBytes:gzipSync(html).length}));

for(const name of ['game-months.js','game-months.css'])await fs.copyFile(new URL('src/'+name,root),new URL('dist/'+name,root));
await fs.mkdir(new URL('dist/books-read/',root),{recursive:true});
const booksHtml=(await fs.readFile(new URL('src/books-read/index.html',root),'utf8'))
 .replace('AUTH_CONFIG',JSON.stringify(authConfig))
 .replace('href="style.css"','href="style.css?v='+runtimeVersion+'"')
 .replace('src="bootstrap.js"','src="bootstrap.js?v='+runtimeVersion+'"')
 .replace('</head>','<style>'+await fs.readFile(new URL('src/autumn-main.css',root),'utf8')+'</style></head>')
 .replace('</body>','<script defer src="/temponotes/autumn.js?v='+runtimeVersion+'"></script></body>');
await fs.writeFile(new URL('dist/books-read/index.html',root),addPrivateRoutes(booksHtml));
const booksBoot=(await fs.readFile(new URL('src/books-read/bootstrap.js',root),'utf8'))
 .replace(/from '(\.{1,2}\/[^']+\.(?:mjs|js))'/g,(_,path)=>"from '"+path+'?v='+runtimeVersion+"'");
await fs.writeFile(new URL('dist/books-read/bootstrap.js',root),booksBoot);
for(const file of ['style.css','catalog.mjs'])await fs.copyFile(new URL('src/books-read/'+file,root),new URL('dist/books-read/'+file,root));
for(const route of ['monthly-logs','goals','targets','plans']){
 const legacy=new URL('dist/'+route+'/',root);
 await fs.mkdir(legacy,{recursive:true});
 for(const file of ['bootstrap.js','store.mjs'])await fs.rm(new URL(file,legacy),{force:true});
 await fs.writeFile(new URL('index.html',legacy),'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Books Read</title><meta http-equiv="refresh" content="0;url=/books-read/"><link rel="canonical" href="/books-read/"></head><body><a href="/books-read/">Books Read</a></body></html>');
}
await fs.cp(new URL('src/book-reader/',root),new URL('dist/book-reader/',root),{recursive:true});
const {buildShared}=await import('./build-shared.mjs');await buildShared(root);

// Preserve versioned assets for existing tabs while moving the public page.
const oldTaskPage=new URL('dist/temponotes/index.html',root);
const taskPage=await fs.readFile(oldTaskPage,'utf8');
await fs.mkdir(new URL('dist/games/',root),{recursive:true});
await fs.copyFile(new URL('dist/index.html',root),new URL('dist/games/index.html',root));
const calendarHome=taskPage.replace('<head>','<head><base href="/temponotes/">');
await fs.mkdir(new URL('dist/tempotasks/',root),{recursive:true});
await fs.writeFile(new URL('dist/tempotasks/index.html',root),calendarHome);
await fs.writeFile(oldTaskPage,'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>IMEROLOGIO</title><link rel="canonical" href="/tempotasks/"><script>location.replace("/tempotasks/"+location.search+location.hash)</script><meta http-equiv="refresh" content="0;url=/tempotasks/"></head><body><a href="/tempotasks/">IMEROLOGIO</a></body></html>');

const {buildPageWarmup}=await import('./build-page-warmup.mjs');await buildPageWarmup(root);

const {buildDayAnimal}=await import('./build-day-animal.mjs');await buildDayAnimal(root,runtimeVersion);

const {buildSecurity}=await import('./build-security.mjs');await buildSecurity(root);
