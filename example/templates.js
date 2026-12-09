// Email templates. Edit freely: this file is plain text, and the app reloads it every time you open a page.
//
// Fill-ins the app replaces for you:
//   {coach}  coach's last name        {school}  school name
//   {pr}     your PR (from Settings)  {major}   the program you're targeting there
//   {first}  date of your first email to that school
// Anything in [square brackets] is for you to fill in before sending.
//
// kind 'followup' = the weekly nudge. The app picks the first one whose question that
// school has NOT already received, so you never ask the same coach the same thing twice.
// All the others you pick by hand from the Draft menu.

window.TEMPLATES = [
  // ---------- weekly follow-ups (one new question each time)
  { kind: 'followup', name: 'Follow-up: recruiting process',
    body: `I wanted to follow up on my interest in {school} for fall 2027. What does your recruiting process look like for graduate transfers?` },
  { kind: 'followup', name: 'Follow-up: room in the group',
    body: `I’m still interested in {school} for fall 2027. Do you have a sense of when you’ll know whether there’s room for a graduate transfer in the men’s hurdles group?` },
  { kind: 'followup', name: 'Follow-up: brief call',
    body: `I’m following up on my interest in {school} for fall 2027. Would you be open to a brief call about the program and your plans for the hurdles group?` },
  { kind: 'followup', name: 'Follow-up: target mark',
    body: `I’m still very interested in {school} for fall 2027. Is there a mark you’d want to see from me this season for you to consider me?` },
  { kind: 'followup', name: 'Follow-up: anything else to send',
    body: `I wanted to check in again about fall 2027. Is there anything else I can send you, such as my transcript or more race video, that would help with your evaluation?` },
  { kind: 'followup', name: 'Follow-up: grad program fit',
    body: `I’m still interested in {school} and the {major} program for fall 2027. Are you planning to add any graduate transfers in the 400m hurdles?` },
  { kind: 'followup', name: 'Follow-up: right person on staff',
    body: `I wanted to follow up once more about fall 2027. If you’re not the right person for the men’s 400m hurdles, is there someone else on staff I should reach out to?` },
  { kind: 'followup', name: 'Follow-up: when to check back',
    body: `I hope preparation for the season is going well. I’m still very interested in {school} for fall 2027. When would be a good time to check back in with you?` },

  // ---------- first contact
  { kind: 'other', name: 'First email (full intro)',
    subject: 'Fall 2027 Graduate Transfer | {name} | {pr} 400H',
    body: `My name is [your name], and I’m a 400m hurdler at [your school] in the graduate transfer portal for fall 2027. My PR is {pr}, and [your best result last season]. [One line about a team result.]

I’m graduating this spring with a bachelor’s degree in [major] and expect to have [N] years of eligibility remaining. I’m interested in pursuing a master’s degree at {school} while continuing to develop in the hurdles.

Are you recruiting graduate transfers in the 400m hurdles for fall 2027? I’d appreciate the chance to discuss where I might fit and what marks you’d want to see from me this season.

TFRRS Profile: [your TFRRS link]
{pr} Race Video: [race video link]`, signature: 'full' },
  { kind: 'other', name: 'Referred by another coach',
    body: `Coach [name] suggested I reach out to you about the men’s 400m hurdles. I’m a 400m hurdler at [your school] in the graduate transfer portal for fall 2027, with a PR of {pr}.

I’m graduating this spring with a [major] degree, have [N] years of eligibility remaining, and I’m interested in the {major} program at {school}. Are you recruiting graduate transfers in the 400m hurdles for fall 2027?

TFRRS Profile: [your TFRRS link]
{pr} Race Video: [race video link]`, signature: 'full' },

  // ---------- after they respond
  { kind: 'other', name: 'Thank you after a call',
    body: `Thank you for taking the time to talk with me [today / yesterday]. I enjoyed learning more about {school} and your plans for the hurdles group, and I’m even more interested in competing for you in fall 2027.

[Next step you agreed on, e.g. I’ll send my unofficial transcript this week.]` },
  { kind: 'other', name: 'Reply: roster full / wait until spring',
    body: `Thank you for letting me know where things stand. I understand, and I’m still very interested in {school}. I’ll keep you updated on my season. Would it be okay if I checked back in with you in [the spring / after conference]?` },
  { kind: 'other', name: 'Reply: they asked for a mark',
    body: `Thank you for the feedback. [Mark] is a goal I’m training toward this season, and I’ll send you my results as I get closer. Is there a meet on our schedule where you’d like to see me run?` },
  { kind: 'other', name: 'Sending what they asked for',
    body: `As requested, I’ve attached my [unofficial transcript / race video / training history]. Please let me know if you need anything else from me.` },
  { kind: 'other', name: 'Asking about financial support',
    body: `Thank you again for your interest. Could you share what kind of financial support might be available for a graduate transfer in my situation?` },
  { kind: 'other', name: 'Asking about a visit',
    body: `I’m very interested in {school} for fall 2027 and would love to visit campus to meet the team and learn more about the {major} program. Would a visit be possible this [winter / spring]?` },

  // ---------- updates
  { kind: 'other', name: 'Season / PR update',
    body: `I wanted to share an update from this weekend. I ran [mark] in the [400m hurdles / open 400m] at [meet].

[Race video link]

I’m still very interested in {school} for fall 2027 and would appreciate hearing where I stand.` },
  { kind: 'other', name: 'Applied to the grad program',
    body: `I wanted to let you know that I’ve applied to the {major} program at {school} for fall 2027. I’m still very interested in joining the hurdles group. Is there anything else you need from me on the athletics side?` },
  { kind: 'other', name: 'Admitted to the grad program',
    body: `I’m excited to share that I’ve been admitted to the {major} program at {school} for fall 2027. I’d love to talk about joining the team. Would you have time for a call in the next couple of weeks?` },

  // ---------- closing the loop
  { kind: 'other', name: 'Committed elsewhere',
    body: `I wanted to let you know that I’ve decided to continue my career at [school] for fall 2027. Thank you for your time and for considering me. I really appreciated it, and I wish you and the team a great season.` },
];

// Your sign-offs. 'short' is what you use on follow-ups; 'full' is on your first email.
window.SIGNATURES = {
  short: `Thank you,
[Your name]`,
  full: `Thank you,
[Your name]
[Your school] Track & Field
[phone]`,
};
