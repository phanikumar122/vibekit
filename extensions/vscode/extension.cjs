const vscode = require('vscode');
const { execFile } = require('node:child_process');
const path = require('node:path');
const run = require('node:util').promisify(execFile);

exports.activate = (context) => {
  for (const command of ['resume', 'context', 'review', 'ship', 'fix']) {
    context.subscriptions.push(
      vscode.commands.registerCommand('vibekit.' + command, async () => {
        try {
          const editor = vscode.window.activeTextEditor;
          const folder =
            (editor && vscode.workspace.getWorkspaceFolder(editor.document.uri)) ||
            vscode.workspace.workspaceFolders?.[0];
          if (!folder || !vscode.workspace.isTrusted)
            throw new Error('Open a trusted workspace first.');
          const cli =
            vscode.workspace.getConfiguration('vibekit').get('cliPath') ||
            path.resolve(__dirname, '../../apps/cli/dist/cli.js');
          const args = [cli, command, '--cwd', folder.uri.fsPath];
          if (command === 'fix') {
            const text = editor?.document.getText(editor.selection);
            if (!text) throw new Error('Select error output in the editor first.');
            args.push('--', text);
          } else if (command !== 'resume') {
            const task = await vscode.window.showInputBox({
              prompt: 'Describe your task',
              placeHolder: 'Fix the cart total',
            });
            if (!task?.trim()) return;
            args.push('--');
            args.push(task);
          }
          const { stdout } = await run('node', args, {
            windowsHide: true,
            timeout: 45000,
            maxBuffer: 4 * 1024 * 1024,
          });
          const doc = await vscode.workspace.openTextDocument({
            language: 'markdown',
            content: stdout,
          });
          await vscode.window.showTextDocument(doc, { preview: false });
        } catch (e) {
          vscode.window.showErrorMessage('VibeKit · ' + (e.stderr || e.message));
        }
      }),
    );
  }
};
