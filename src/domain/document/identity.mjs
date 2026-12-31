export const identifierPattern='^[a-zA-Z][\\w-]{0,99}$'
const pattern=new RegExp(identifierPattern)
export function isValidId(value){return pattern.test(value)}
