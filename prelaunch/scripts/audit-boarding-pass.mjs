// Run PreMailCheck against a fully rendered synthetic message; no network or send.
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {boardingPass} from '../src/boarding-pass.js';
const cli=resolve(process.argv[2]||'../dist/premailcheck-cli.js');
const tmp=mkdtempSync(join(tmpdir(),'pmc-boarding-audit-'));
try{
 const mail=boardingPass('https://premailcheck.com/confirm-boarding/#token='+'a'.repeat(64),'https://premailcheck.com/unsubscribe/#token=00000000-0000-4000-8000-000000000000.'+'b'.repeat(64));
 writeFileSync(join(tmp,'email.html'),mail.html);writeFileSync(join(tmp,'email.txt'),mail.text);
 execFileSync(process.execPath,[cli,join(tmp,'email.html'),'--text',join(tmp,'email.txt'),'--subject',mail.subject,'--preset','transactional','--format','json','--output',join(tmp,'qa.json'),'--fail-on','none'],{stdio:'inherit'});
 const report=JSON.parse(readFileSync(join(tmp,'qa.json'),'utf8')).results[0];
 if(!report||!Array.isArray(report.findings)||!report.coverage?.rulesRun?.length)throw Error('Missing QA evidence');
 // No invented business address. This is a narrowly scoped, tracked exception for this requested confirmation email only.
 const unexpected=report.findings.filter(f=>f.ruleId!=='compliance-address'||f.severity==='error');
 console.log('Boarding pass QA:',report.coverage.rulesRun.length,'rules;',report.summary.errors,'errors;',report.summary.warnings,'warnings;',report.summary.infos,'infos.');
 for(const f of report.findings)console.log(f.ruleId,f.severity,f.message);
 if(unexpected.length)throw Error('Unexpected boarding-pass QA findings; review before release.');
 console.log('Gate passed. Postal-address warning remains explicitly tracked; this is not legal certification.');
}finally{rmSync(tmp,{force:true,recursive:true})}
