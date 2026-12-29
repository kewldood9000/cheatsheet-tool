export const identifierPattern='^[a-zA-Z][\\w-]{0,99}$'
const pattern=new RegExp(identifierPattern)
export function isValidId(value){return pattern.test(value)}
export function check(ok,msg){if(!ok)throw Error(msg)}
