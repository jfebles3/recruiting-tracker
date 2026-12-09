"""Made-up demo data: a fictional 800m runner and real school names with invented coaches and email.

`python app.py --demo` seeds demo.db from this once. Delete demo.db to start the demo over.
Nothing here is a real person or a real email address.
"""
import random, time

CONFS = {
    'Big Ten': ['Rutgers', 'Minnesota', 'Michigan', 'Iowa', 'Wisconsin', 'Illinois', 'Ohio State', 'Maryland', 'Washington',
                'Penn State', 'Nebraska', 'Oregon', 'USC'],
    'Big 12': ['Colorado', 'Iowa State', 'Cincinnati', 'Houston', 'Oklahoma State', 'Kansas', 'Baylor', 'Arizona State', 'Texas Tech'],
    'ACC': ['Pittsburgh', 'Georgia Tech', 'Notre Dame', 'Virginia', 'California', 'Stanford', 'NC State', 'Clemson', 'Louisville'],
    'SEC': ['Tennessee', 'Texas', 'Florida', 'Texas A&M', 'Arkansas', 'Georgia'],
}
FIRST = ['Dana', 'Chris', 'Morgan', 'Jordan', 'Pat', 'Casey', 'Riley', 'Jamie', 'Taylor', 'Drew', 'Sam', 'Avery', 'Quinn', 'Reese']
LAST = ['Reed', 'Okafor', 'Lindqvist', 'Brennan', 'Castillo', 'Whitaker', 'Nakamura', 'Holloway', 'Abernathy', 'Delgado', 'Fischer',
        'Mbeki', 'Sorensen', 'Prescott', 'Vance', 'Ortega']
PROGRAMS = ['MS Data Science', 'MBA', 'MS Finance', 'MS Computer Science', 'MS Sport Management', 'MEd Kinesiology']
ME = 'alex.rivera@example.com'

DECLINES = ['Thanks for reaching out. Our roster is full in the middle distance group for next year, so we are not looking to add '
            'anyone right now. Best of luck with your search.']
REPLIES = ['Thanks for the note, Alex. We are still building our board for next fall. Send me your indoor schedule and we will keep an eye on you.',
           'Appreciate you reaching out. You would need to be around {target} to score for us at conference. Keep us posted on your season.',
           'Good to hear from you. What are you thinking for a grad program? Our admissions timeline matters for transfers.',
           'Thanks Alex. Can you send your unofficial transcript and a race video from your best 800?']
TALKING = ['Great talking with you today. As we discussed, we would want to see you near {target} by conference. Let us set up a visit in the spring.',
           'Enjoyed the call. Next step is getting you through grad admissions; I will connect you with our compliance office.']


def seed(c):
    rng = random.Random(7)
    now = int(time.time() * 1000)
    day = 86_400_000
    settings = {'name': 'Alex Rivera', 'event': '800', 'pr': '1:49.85', 'term': 'Fall 2027', 'home_school': 'Villanova',
                'home_domain': 'villanova.example.edu', 'home_lat': '40.037', 'home_lon': '-75.343', 'cadence_days': '7', 'me': ME,
                'subject': '{term} Graduate Transfer | {name} | {pr} {event}'}
    for k, v in settings.items():
        c.execute('insert or replace into settings values(?,?)', (k, v))

    schools = [(s, conf) for conf, names in CONFS.items() for s in names]
    rng.shuffle(schools)
    plan = (['offer'] + ['talking'] * 4 + ['needs_reply'] * 4 + ['answered'] * 3 + ['declined'] * 3
            + ['due'] * 8 + ['recent'] * 6)
    plan += ['none'] * (len(schools) - len(plan))
    msg_n = 0

    def mail(sid, thread, out, coach, email, subject, body, ts, seen=1):
        nonlocal msg_n
        msg_n += 1
        c.execute('insert into messages values(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                  (f'demo{msg_n}', thread, sid, 'out' if out else 'in', ME if out else email, 'Alex Rivera' if out else coach,
                   email if out else ME, subject, body[:120], body, ts, 1, seen))

    for rank, ((name, conf), kind) in enumerate(zip(schools, plan), 1):
        best_now = round(rng.uniform(106.8, 111.5), 2)
        returning = round(best_now + rng.choice([0, 0, rng.uniform(.3, 2.2)]), 2)
        clock = lambda v: f'{int(v // 60)}:{v % 60:05.2f}'
        cur = c.execute('insert into schools(name, conference, rank, roster_best, fall_best, major) values(?,?,?,?,?,?)',
                        (name, conf, rank, clock(best_now), clock(returning), rng.choice(PROGRAMS)))
        sid = cur.lastrowid
        coach = f'{rng.choice(FIRST)} {rng.choice(LAST)}'
        slug = name.lower().replace(' ', '').replace('&', '').replace('.', '')
        email = f'{coach.split()[0][0].lower()}{coach.split()[1].lower()}@{slug}.example.edu'
        c.execute('insert into contacts(school_id, name, email, role) values(?,?,?,?)', (sid, coach, email, 'Middle distance coach'))
        target = clock(round(min(best_now, returning) - rng.uniform(0, 1.2), 2))
        subject = f'Fall 2027 Graduate Transfer | Alex Rivera | 1:49.85 800'
        intro = (f'My name is Alex Rivera, and I run the 800 at Villanova. I am in the graduate transfer portal for fall 2027 '
                 f'with a PR of 1:49.85. Are you recruiting graduate transfers in the 800 for {name}?')
        thread, t0 = f't{sid}', now - rng.randint(25, 60) * day
        if kind == 'none':
            continue
        if kind == 'recent':
            mail(sid, thread, True, coach, email, subject, intro, now - rng.randint(1, 5) * day)
            continue
        if kind == 'due':
            mail(sid, thread, True, coach, email, subject, intro, now - rng.randint(9, 22) * day)
            continue
        mail(sid, thread, True, coach, email, subject, intro, t0)
        t1 = t0 + rng.randint(1, 6) * day
        if kind == 'declined':
            mail(sid, thread, False, coach, email, 'Re: ' + subject, rng.choice(DECLINES), t1)
        elif kind == 'needs_reply':
            mail(sid, thread, False, coach, email, 'Re: ' + subject, rng.choice(REPLIES).format(target=target), now - rng.randint(0, 3) * day, seen=0)
        elif kind == 'answered':
            mail(sid, thread, False, coach, email, 'Re: ' + subject, rng.choice(REPLIES).format(target=target), t1)
            mail(sid, thread, True, coach, email, 'Re: ' + subject, 'Thank you, Coach. I will send my indoor schedule this week.', t1 + day)
        else:  # talking, offer
            mail(sid, thread, False, coach, email, 'Re: ' + subject, REPLIES[0], t1)
            mail(sid, thread, True, coach, email, 'Re: ' + subject, 'Thank you, Coach. Would you have time for a call this week?', t1 + day)
            call = t1 + rng.randint(3, 8) * day
            c.execute('insert into logs(school_id, ts, kind, text) values(?,?,?,?)', (sid, call, 'call', rng.choice(TALKING).format(target=target)))
            c.execute('update schools set stage=? where id=?', ('Offer' if kind == 'offer' else 'Talking', sid))
            if kind == 'offer':
                c.execute('insert into logs(school_id, ts, kind, text) values(?,?,?,?)',
                          (sid, now - 2 * day, 'call', 'Coach offered a roster spot with partial aid, pending grad admission.'))
        if kind in ('talking', 'offer', 'answered'):
            prog = rng.choice(PROGRAMS)
            status = rng.choice(['Applied', 'Planning', 'Admitted']) if kind != 'answered' else 'Planning'
            deadline = time.strftime('%Y-%m-%d', time.localtime((now + rng.randint(10, 120) * day) / 1000))
            c.execute('insert into programs(school_id, use, program, deadline_date, deadline_text, source, status) values(?,?,?,?,?,?,?)',
                      (sid, 'Preferred', prog, deadline, deadline, f'https://grad.{slug}.example.edu', status))
            if status in ('Applied', 'Admitted'):
                msg_n += 1
                body = ('Congratulations! You have been admitted to the ' + prog + ' program.' if status == 'Admitted'
                        else 'Thank you for applying. Your application has been received and is under review.')
                c.execute('insert into messages values(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                          (f'demo{msg_n}', f'g{sid}', sid, 'in', f'admissions@grad.{slug}.example.edu', f'{name} Graduate Admissions', ME,
                           f'{prog} application update', body[:120], body, now - rng.randint(2, 20) * day, 0, 1))
