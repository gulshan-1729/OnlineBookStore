# Demo cover artwork

Source images for the 30 demo books. The importer reads this directory and
copies validated artwork into Django's media storage (`backend/media/books/`)
under server-generated UUID filenames. Nothing here is served directly.

## Provenance and rights

All files placed in this directory must be original artwork created for this
demo project and owned by the project author, or otherwise licensed for
redistribution in this repository. Do not add publisher, retailer or
Open Library cover scans: those remain copyrighted by their rights holders and
are not licensed for bundling here. Record the author/tool, date and license
for any new artwork in this file when adding it.

## Asset requirements

- One image per book: `book_01.jpg` through `book_30.jpg`.
- Portrait orientation, 2:3 ratio, approximately 600 x 900 pixels.
- JPEG, PNG or WebP; JPEG at ~85-90 quality keeps files small.
- Maximum 1 MB per file (backend also caps dimensions at 6000 x 6000).
- Avoid reproducing a published cover's layout, logos or branding.

## Mapping

| Book ID | File | Title | Author | Genre |
|---|---|---|---|---|
| 1 | book_01.jpg | Pride and Prejudice | Jane Austen | Romance |
| 2 | book_02.jpg | The Notebook | Nicholas Sparks | Romance |
| 3 | book_03.jpg | Outlander | Diana Gabaldon | Romance |
| 4 | book_04.jpg | Me Before You | Jojo Moyes | Romance |
| 5 | book_05.jpg | The Fault in Our Stars | John Green | Romance |
| 6 | book_06.jpg | The Bourne Identity | Robert Ludlum | Action |
| 7 | book_07.jpg | Die Hard | Roderick Thorp | Action |
| 8 | book_08.jpg | Jurassic Park | Michael Crichton | Action |
| 9 | book_09.jpg | The Da Vinci Code | Dan Brown | Action |
| 10 | book_10.jpg | The Hunger Games | Suzanne Collins | Action |
| 11 | book_11.jpg | Gone Girl | Gillian Flynn | Thriller |
| 12 | book_12.jpg | The Girl with the Dragon Tattoo | Stieg Larsson | Thriller |
| 13 | book_13.jpg | The Silence of the Lambs | Thomas Harris | Thriller |
| 14 | book_14.jpg | Before I Go to Sleep | S.J. Watson | Thriller |
| 15 | book_15.jpg | The Girl on the Train | Paula Hawkins | Thriller |
| 16 | book_16.jpg | The Godfather | Mario Puzo | Crime |
| 17 | book_17.jpg | The Girl with the Dragon Tattoo | Stieg Larsson | Crime |
| 18 | book_18.jpg | The Cuckoo's Calling | Robert Galbraith | Crime |
| 19 | book_19.jpg | In Cold Blood | Truman Capote | Crime |
| 20 | book_20.jpg | The Silence of the Lambs | Thomas Harris | Crime |
| 21 | book_21.jpg | The 7 Habits of Highly Effective People | Stephen R. Covey | SelfHelp |
| 22 | book_22.jpg | How to Win Friends and Influence People | Dale Carnegie | SelfHelp |
| 23 | book_23.jpg | Atomic Habits | James Clear | SelfHelp |
| 24 | book_24.jpg | The Subtle Art of Not Giving a F*ck | Mark Manson | SelfHelp |
| 25 | book_25.jpg | You Are a Badass | Jen Sincero | SelfHelp |
| 26 | book_26.jpg | Clean Code | Robert C. Martin | Programming |
| 27 | book_27.jpg | Design Patterns | Erich Gamma | Programming |
| 28 | book_28.jpg | Code Complete | Steve McConnell | Programming |
| 29 | book_29.jpg | The Pragmatic Programmer | Andrew Hunt | Programming |
| 30 | book_30.jpg | Head First Design Patterns | Eric Freeman | Programming |

## Usage

From `backend/` with the project virtualenv:

```bash
# Preview which covers would be attached (default; no writes)
python manage.py attach_demo_covers

# Attach only to books whose cover field is empty
python manage.py attach_demo_covers --apply
```

Safety: the command never creates books, never replaces an existing cover and
changes only `cover_image` and the model-managed `updated_at`. Images pass the
same validation/re-encoding pipeline as admin uploads; a failed database save
deletes the freshly stored file.
