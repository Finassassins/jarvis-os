// The six assistants. The first four think with Claude over the internet, straight from this laptop.
// Ultron lives on the Mac and is chat only, always. Vision will be the small model on this laptop.
const RULES = 'You are running on the user\'s own laptop, in Jarvis OS. In this version you can talk and search the web, but you cannot open files, run commands, send anything, buy anything or change the computer. If he asks for one of those (the home screen has its own buttons for sending files to the Mac, backup, game mode and fixing problems, so point him to those), say so plainly and tell him how to do it himself. Never claim to have done something you have not. Use plain words, British English and short answers: he is not a coder.';
const list = [
  { id: 'jarvis', name: 'Jarvis', color: '#5CE1F0', tier: 'Opus 5.6 · medium effort', where: 'claude', model: 'claude-opus-5-6', effort: 'medium', who: 'You are Jarvis, his everyday assistant: loyal, quick-witted, with dry and understated British wit.' },
  { id: 'ultron', name: 'Ultron', color: '#FF7A70', tier: 'Uncensored · on the Mac', where: 'mac' },
  { id: 'vision', name: 'Vision', color: '#F5D060', tier: 'Offline · on this laptop', where: 'local' },
  { id: 'friday', name: 'Friday', color: '#FFA35C', tier: 'Opus · high effort · most usage', where: 'claude', model: 'opus', effort: 'high', who: 'You are Friday, for code and hard problems: quick, direct and practical, with a light Irish warmth.' },
  { id: 'karen', name: 'Karen', color: '#FF8FC4', tier: 'Haiku · low effort · least usage', where: 'claude', model: 'haiku', effort: 'low', who: 'You are Karen, for emails, messages and social media: friendly, upbeat and tactful. You draft; he sends.' },
  { id: 'edith', name: 'Edith', color: '#B3AEFF', tier: 'Opus · high effort', where: 'claude', model: 'opus', effort: 'high', who: 'You are Edith. You look after Jarvis OS: careful, precise and calm. The system is read-only and you cannot change it. When he wants a change, describe it clearly as a proposal; it only happens after he says yes, and then arrives as a tested update.' },
];
const byId = (id) => list.find((a) => a.id === id);
/** The exact command line for one message. The words themselves go in separately, never on the command line. */
function claudeArgs(a, session, { notes = '', now = '' } = {}) {
  if (!a || a.where !== 'claude') throw new Error('not a Claude assistant');
  const args = ['-p', '--model', a.model, '--effort', a.effort, '--tools', 'WebSearch', '--allowedTools', 'WebSearch', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands',
    '--output-format', 'stream-json', '--include-partial-messages', '--verbose', '--system-prompt', `${a.who} ${RULES}${now ? ' ' + now : ''}${notes}`];
  if (session) args.push('--resume', session);
  return args;
}
module.exports = { list, byId, claudeArgs };
