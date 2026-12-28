import { targetName, formatName } from '../core/targets.ts'
import template from '../../templates/whereismyexe.yml'
export const ref = __ACTION_REF__
export const workflow = (mode) =>
  template
    .replace('__SHA__', ref)
    .replace('__MODE__', mode)
    .replace('__PR__', mode === 'pr' ? '  pull-requests: write' : '')
export function instructions(name, tag, mode, links, lang) {
  const auto = mode !== 'static',
    ru = lang === 'ru'
  const step = '- uses: cuk3/WhereIsMyEXE@' + ref + '\n  with:\n    mode: ' + mode
  return [
    '# WhereIsMyEXE · ' +
      name +
      ' · ' +
      (tag || 'Latest').replace(/[^a-zA-Z0-9_.\/-]/gu, (c) => '&#' + c.codePointAt(0) + ';'),
    '',
    ru
      ? '1. Проверь совпадения имён файлов. Скопируй папку whereismyexe/ в корень проекта.'
      : '1. Check for name conflicts. Copy whereismyexe/ to the project root.',
    ru
      ? '2. Вставь содержимое buttons.md в корневой README.md. Если блок уже был, замени его вместе с обоими маркерами.'
      : '2. Paste buttons.md into the root README.md. Replace the old block including its markers if present.',
    ...(auto
      ? [
          ru
            ? '3. Добавь файлы из скрытой папки .github/ с сохранением путей. Проверь права и зафиксируй изменения в основной ветке до выпуска нового тега.'
            : '3. Copy the files under the hidden .github/ folder, keeping paths. Check permissions and commit to the default branch before tagging a release.',
          ru
            ? '4. Запусти проверку в Actions → WhereIsMyEXE → Run workflow. Для записи отключи флажок проверки.'
            : '4. Test with Actions → WhereIsMyEXE → Run workflow. Uncheck preview to write.',
          mode === 'pr'
            ? ru
              ? 'Нужно разрешение создавать PR. Для публикации изменений объедини PR.'
              : 'Allow Actions to open PRs. Merge the PR to publish updates.'
            : ru
              ? 'Нужна запись в основную ветку. При защите ветки выбери режим PR.'
              : 'Allow writes to the default branch. For protected branches select PR mode.',
          '',
          ru
            ? 'Если релиз публикуется через GITHUB_TOKEN, добавь этот шаг в процесс публикации после загрузки файлов. Используй те же права и группу concurrency, что в комплекте.'
            : 'For releases published with GITHUB_TOKEN add this step to the publishing job after uploads. Match workflow permissions and concurrency group.',
          '',
          '```yaml',
          step,
          '```',
          '',
          ru
            ? 'Плановую сверку можно отключить, убрав schedule из workflow.'
            : 'Remove schedule from the workflow to disable the daily check.',
          'https://github.com/cuk3/WhereIsMyEXE#installation',
        ]
      : [
          ru
            ? '3. Зафиксируй файлы. Это статический комплект. Обновляй его вручную.'
            : '3. Commit the files. This is a static kit. Update it manually.',
        ]),
    '',
    ...(auto
      ? [
          ru
            ? 'Action обновляет только выбранные кнопки. Если для одной из них не удаётся выбрать ровно один файл, весь блок остаётся прежним. Для новых платформ заново создай комплект.'
            : 'The Action updates only the selected buttons. If a rule fails to match exactly one file, the entire block stays unchanged. Generate a fresh kit to include new platforms.',
          '',
        ]
      : []),
    ...links.map((f) => '- ' + targetName(f) + ' · ' + formatName(f) + ' · ' + f.url),
    '',
    ru ? '## Добровольная подпись' : '## Optional credit',
    '',
    ru
      ? 'Если хочешь указать автора, добавь строку после закрывающего комментария WhereIsMyEXE. Так она сохранится при обновлении.'
      : 'To credit the author, add this line after the closing WhereIsMyEXE comment so updates preserve it.',
    '',
    '```markdown',
    ru
      ? 'Кнопки созданы в [WhereIsMyEXE](https://github.com/cuk3/WhereIsMyEXE) от [cuk3](https://github.com/cuk3).'
      : 'Made with [WhereIsMyEXE](https://github.com/cuk3/WhereIsMyEXE) by [cuk3](https://github.com/cuk3).',
    '```',
    '',
    'WhereIsMyEXE © 2026 cuk3 · [MIT](https://github.com/cuk3/WhereIsMyEXE/blob/main/LICENSE)',
    '',
  ].join('\n')
}
