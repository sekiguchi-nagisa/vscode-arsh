const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const oniguruma = require('vscode-oniguruma');
const { INITIAL, Registry } = require('vscode-textmate');
const { contributes } = require('../package.json');

describe('arsh TextMate grammar', function () {
    let registry;
    let grammar;

    before(async function () {
        const spec = contributes.grammars.find(g => g.language === 'arsh');
        const wasm = fs.readFileSync(require.resolve('vscode-oniguruma/release/onig.wasm'));
        registry = new Registry({
            onigLib: oniguruma.loadWASM(wasm).then(() => oniguruma),
            loadGrammar: async scope => scope === spec.scopeName
                ? require(path.resolve(__dirname, '..', spec.path)) : null
        });
        grammar = await registry.loadGrammar('source.arsh');
        assert.ok(grammar, 'Expected the extension to contribute source.arsh');
    });

    after(function () {
        registry?.dispose();
    });

    // Compare the text and innermost scope of each highlighted token.
    function tokens(line) {
        return grammar.tokenizeLine(line, INITIAL).tokens
            .filter(token => token.scopes.length > 1)
            .map(token => [line.slice(token.startIndex, token.endIndex), token.scopes.at(-1)]);
    }

    it('only starts a comment at the beginning of a line or after whitespace', function () {
        assert.deepEqual(tokens('# echo'), [['# echo', 'comment.line.number-sign.arsh']]);
        assert.deepEqual(tokens('foo#bar $# # comment'), [
            ['$#', 'variable.other.arsh'],
            [' # comment', 'comment.line.number-sign.arsh']
        ]);
    });

    it('recognizes built-ins but not a colon inside a word', function () {
        assert.deepEqual(tokens('echo a:b'), [['echo', 'entity.name.function.arsh']]);
    });

    it('keeps a hash inside a string after an escaped quote', function () {
        assert.deepEqual(tokens('"\\" # text"'), [
            ['"', 'string.quoted.double.arsh'],
            ['\\"', 'constant.character.escape.arsh'],
            [' # text', 'string.quoted.double.arsh'],
            ['"', 'string.quoted.double.arsh']
        ]);
    });

    it('includes escaped slashes and flags in regex literals', function () {
        assert.deepEqual(tokens('$/foo\\/bar/imu $/abc/v'), [
            ['$/foo\\/bar/imu', 'string.regexp.arsh'],
            ['$/abc/v', 'string.regexp.arsh']
        ]);
    });

    it('recognizes type as a whole word', function () {
        assert.deepEqual(tokens('type Prototype = Int'), [['type', 'storage.type.arsh']]);
    });

    it('distinguishes control flow, variables, operators and numbers', function () {
        assert.deepEqual(tokens('if $x is Int { return 0x2a }'), [
            ['if', 'keyword.control.arsh'],
            ['$x', 'variable.other.arsh'],
            ['is', 'keyword.operator.arsh'],
            ['return', 'keyword.control.arsh'],
            ['0x2a', 'constant.numeric.arsh']
        ]);
    });
});
