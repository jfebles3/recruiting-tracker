"""Self-check: python test_app.py  (uses a throwaway database, never recruit.db)"""
import base64, os, tempfile, unittest
import app

ME = 'me@gmail.com'


def msg(i, frm, to, thread='t1', body='Hi', ts=1):
    return {'id': i, 'thread_id': thread, 'from_addr': frm, 'from_name': 'Coach X', 'to_addrs': to,
            'subject': 's', 'snippet': '', 'body': body, 'ts': ts}


class T(unittest.TestCase):
    def setUp(self):
        app.DB = os.path.join(tempfile.mkdtemp(), 't.db')
        self.c = app.db()
        self.c.executescript(app.SCHEMA)
        self.c.execute("insert into schools(id, name, rank) values(1, 'Iowa State', 3), (2, 'Cincinnati', 9)")
        self.c.execute("insert into contacts(school_id, name, email) values(1, 'Coach A', 'coach@state.edu'), (2, 'Coach B', 'Coach@city.edu')")

    def tearDown(self):
        self.c.close()

    def test_outbound_then_reply(self):
        self.assertTrue(app.store_message(self.c, ME, msg('a', ME, ['coach@state.edu'])))
        self.assertTrue(app.store_message(self.c, ME, msg('b', 'coach@state.edu', [ME], ts=2)))
        rows = self.c.execute('select id, school_id, direction, is_coach, seen from messages order by ts').fetchall()
        self.assertEqual([tuple(r) for r in rows], [('a', 1, 'out', 1, 1), ('b', 1, 'in', 1, 0)])
        self.assertFalse(app.store_message(self.c, ME, msg('b', 'coach@state.edu', [ME])))  # no duplicates

    def test_redirect_in_my_thread_adds_contact(self):
        app.store_message(self.c, ME, msg('a', ME, ['coach@city.edu'], thread='t2'))
        app.store_message(self.c, ME, msg('b', 'assistant@mail.city.edu', [ME], thread='t2', ts=2))
        r = self.c.execute("select school_id, is_coach, seen from messages where id='b'").fetchone()
        self.assertEqual(tuple(r), (2, 1, 0))
        self.assertTrue(self.c.execute("select auto from contacts where email='assistant@mail.city.edu'").fetchone()[0])

    def test_same_domain_other_mail_is_not_a_coach_reply(self):
        app.store_message(self.c, ME, msg('g', 'gradadmissions@state.edu', [ME], thread='t9'))
        r = self.c.execute("select school_id, is_coach, seen from messages where id='g'").fetchone()
        self.assertEqual(tuple(r), (1, 0, 1))

    def test_unrelated_mail_skipped(self):
        self.assertFalse(app.store_message(self.c, ME, msg('z', 'news@shop.com', [ME], thread='t5')))

    def test_strip_quoted(self):
        b = 'Hello Coach,\n\nStill interested.\n\nThank you,\nAlex\n\nOn Mon, 23 Nov 2026 08:12:19 -0500, Alex R <x@y.com> wrote:\n\nold text'
        self.assertEqual(app.strip_quoted(b), 'Hello Coach,\n\nStill interested.\n\nThank you,\nAlex')

    def test_parse_gmail_and_deadline(self):
        data = base64.urlsafe_b64encode('Body text'.encode()).decode().rstrip('=')
        m = app.parse_gmail({'id': 'x', 'threadId': 't', 'internalDate': '1796043642000', 'snippet': 'I&#39;m',
                             'payload': {'mimeType': 'multipart/alternative', 'headers': [
                                 {'name': 'From', 'value': 'Coach Y <Coach@State.edu>'},
                                 {'name': 'To', 'value': 'me@gmail.com'}, {'name': 'Cc', 'value': 'a@b.edu'}],
                                 'parts': [{'mimeType': 'text/plain', 'body': {'data': data}}]}})
        self.assertEqual((m['from_addr'], m['to_addrs'], m['body'], m['snippet']),
                         ('coach@state.edu', ['me@gmail.com', 'a@b.edu'], 'Body text', "I'm"))

    def test_add_schools_from_csv_rows(self):
        rows = [{'School': 'Oregon', 'Conference': 'Big Ten', 'Coach': 'Coach C', 'Email': 'c@uo.edu', 'Team best': '1:48.10', 'lat': '44.04'},
                {'school': 'oregon', 'coach': 'Coach D', 'email': 'd@uo.edu'},  # same school again: only a new contact
                {'school': 'Iowa State'}, {'school': ''}]
        self.assertEqual(app.add_schools(self.c, rows), 1)
        r = self.c.execute("select id, rank, conference, roster_best, lat from schools where name='Oregon'").fetchone()
        self.assertEqual(tuple(r)[1:], (10, 'Big Ten', '1:48.10', 44.04))
        self.assertEqual(self.c.execute('select count(*) from contacts where school_id=?', (r[0],)).fetchone()[0], 2)

    def test_home_domain_is_not_used_to_match(self):
        app.set_setting(self.c, 'home_domain', 'state.edu')
        self.assertIn('state.edu', app.freemail(self.c))
        self.assertFalse(app.store_message(self.c, ME, msg('h', 'teammate@state.edu', [ME], thread='t7')))

    def test_demo_seed(self):
        import demo
        c = self.c
        c.execute('delete from schools')
        c.execute('delete from contacts')
        demo.seed(c)
        self.assertEqual(c.execute('select count(*) from schools').fetchone()[0], 37)
        self.assertEqual(app.setting(c, 'event'), '800')


if __name__ == '__main__':
    unittest.main()
