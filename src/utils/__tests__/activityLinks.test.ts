import { describe, it, expect } from 'vitest';
import { buildActivityLinks } from '../activityLinks';

describe('buildActivityLinks', () => {
  it('prefers stored ClickUp and MR urls', () => {
    const links = buildActivityLinks({
      clickupUrl: 'https://app.clickup.com/t/abc',
      mrUrl: 'https://git.example/grupo/repo/-/merge_requests/9',
      taskId: 'other',
      mrIid: 9,
      projectPath: 'grupo/repo',
    });

    expect(links.clickupHref).toBe('https://app.clickup.com/t/abc');
    expect(links.mrHref).toBe('https://git.example/grupo/repo/-/merge_requests/9');
  });

  it('builds defensive fallbacks from ids when urls are missing', () => {
    const links = buildActivityLinks(
      {
        taskId: '17tmpu8jgnt',
        mrIid: 134,
        projectPath: 'desenvolvimento/flex-platform',
      },
      { gitlabBaseUrl: 'https://git.example/' },
    );

    expect(links.clickupHref).toBe('https://app.clickup.com/t/17tmpu8jgnt');
    expect(links.mrHref).toBe(
      'https://git.example/desenvolvimento/flex-platform/-/merge_requests/134',
    );
  });

  it('omits mr link when there is no iid or url', () => {
    const links = buildActivityLinks({ taskId: 't1' });
    expect(links.clickupHref).toBe('https://app.clickup.com/t/t1');
    expect(links.mrHref).toBeUndefined();
  });

  it('omits clickup link when there is no task id or url', () => {
    const links = buildActivityLinks({ mrIid: 1, projectPath: 'a/b' }, {
      gitlabBaseUrl: 'https://git.example',
    });
    expect(links.clickupHref).toBeUndefined();
    expect(links.mrHref).toBe('https://git.example/a/b/-/merge_requests/1');
  });
});
