# AI-Powered Ticket Management System

## Problem

A platform receives hundreds of support emails daily. Their agents manually read, classify, and respond to each ticket - which is slow and leads to impersonal, canned responses.

## Solution

Build a ticket management system that uses AI to automatically classify, respond to, and route support tickets — delivering faster, more personalized responses to students while freeing up agents for complex issues.

## Features

- Receive support emails and create tickets
- Auto-generate human-friendly responses using a knowledge base
- Ticket list with filtering and sorting
- Ticket detail view
- AI-powered ticket classification 
- AI summaries
- AI-suggested replies
- User management (admin only): the admin creates and manages agent accounts
- Dashboard to view and manage all tickets

## Ticket Statuses

A ticket has exactly one status at a time:

- Open
- Resolved
- Closed

## Ticket Categories

A ticket belongs to exactly one category:

- General Question
- Technical Question
- Refund Request

## User Roles

- **Admin**: A single admin account is created automatically when the system is deployed. The admin creates additional agent accounts and manages them.
- **Agent**: Created by the admin. Can view and manage tickets.