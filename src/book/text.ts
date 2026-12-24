// Words moved from the site as it was, unchanged. Nothing here is new.
import type { SongKey } from './songs';

/** The sentence under each song's opening phrase: the old page intros. A song left empty has no line. */
export const INTRO: Record<SongKey, string> = {
  workouts:
    "I believe in cultivating the body daily through a combination of cardiovascular and strength training. Here's a list of my favorite routes.",
  teaching:
    'I believe that if learning should be active, effective teaching that recreates and facilitates discovery in a group setting is more effective than teaching that optimizes for coverage. <a href="https://thedecisionlab.com/biases/hyperbolic-discounting" target="_blank" rel="noopener noreferrer">Late night office hours</a> in Quincy dining hall on the other hand...',
  projects: '',
  photography:
    'I believe in training the <a href="https://www.media.mit.edu/projects/gender-shades/overview/" target="_blank" rel="noopener noreferrer">algorithmic gaze</a> on diverse, real-world data.',
  writing:
    'I believe writing is the best way to maintain executive function and critical thinking skills in an environment of <a href="https://www.media.mit.edu/projects/your-brain-on-chatgpt/overview/" target="_blank" rel="noopener noreferrer">cognitive offloading</a>.',
  reading: '',
};

/** What a search engine or a link preview says about the home page. It is not on the page itself. */
export const DESCRIPTION =
  'Alan Wang currently researches context compression methods for large language models in San Francisco, this site has workouts, teaching, projects, photography, writing, and a reading log.';

export const CONTACT = {
  intro: 'Feel free to contact me at the email below!',
  prompt: 'Attention is all you',
  submit: 'Reveal',
  wrong: 'Not quite, try again!',
  iv: 'yoOCB0q+g9BrqsrQ',
  ct: 'hcJXpN2ekywj+cKECjImuvPk2rYRiRKwoC57MQFco2SEQfRkXAo=',
};
export const LOST_LINE = 'This page does not exist.';
