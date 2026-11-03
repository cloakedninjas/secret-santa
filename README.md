# Secret Santa

## About

This is an Express-based application that provides a simple form for users to sign up to a Secret Santa mailing group.
The host can then login and send out the emails, one per person, telling each person who they need to buy a gift for.

Build Status: [![CircleCI](https://circleci.com/gh/cloakedninjas/secret-santa/tree/master.svg?style=shield)](https://circleci.com/gh/cloakedninjas/secret-santa/tree/master)

## Installation

`$ git clone https://github.com/cloakedninjas/secret-santa.git --depth 1`

## Usage

Copy `.example.env` to `.env` (or run `npm start` once and it will be created for you) and edit it to suit your needs.
`ADMIN_PASSWORD`, `COOKIE_SECRET` and `SESSION_SECRET` are required - the app refuses to start if they are blank.

Run the server using:

`$ npm start`

## Config

Settings are read from environment variables, loaded from `.env`.

**TITLE**

Set the sub heading on the page

**ADMIN_PASSWORD**

The password to access the admin page located at `/admin`

**DEADLINE**

Your chosen deadline, appears on the top left of the screen

**SPEND_LIMIT**

Your chosen purchase allowance, appears on the top left of the screen

**EMAIL_TYPE**, **EMAIL_FROM_ADDRESS**, **SENDGRID_API_KEY**

Currently only Send Grid (https://sendgrid.com/) is supported, sign up for a trial account to send free emails.
Then paste your API key into `.env`

```
EMAIL_TYPE=sendgrid
EMAIL_FROM_ADDRESS=santa@example.com
SENDGRID_API_KEY=abc-123
```

**COOKIE_SECRET**

Used for Express's cookie parser middleware

**SESSION_SECRET**

Used for Express's session middleware

## Customizing

All templates (including the email) are stored in `app/views`, and are fully customizable.

- `layout.ejs` is the main template
- `index.ejs` is what users will see when they register

## Other commands

`npm run <cmd>`
- `test` runs tests
- `lint` runs eslint over code
- `css` build and minifies the CSS
