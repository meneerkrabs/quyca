import {chromium} from 'playwright-core';
const abrir=chromium.launch.bind(chromium);
chromium.launch=o=>abrir({...o,args:[...o.args,'--use-angle=swiftshader']});
