import os
import smtplib

from dotenv import load_dotenv

load_dotenv('.env')
user = os.getenv('EMAIL_HOST_USER', '')
pwd = os.getenv('EMAIL_HOST_PASSWORD', '')
print('user:', repr(user))
print('password length:', len(pwd), '| ascii only:', pwd.isascii())  # بيطبع الطول بس، مش الباسورد

server = smtplib.SMTP('smtp.gmail.com', 587, timeout=15)
server.set_debuglevel(1)
server.ehlo()
server.starttls()
server.ehlo()
server.login(user, pwd)
print('LOGIN OK')
server.quit()
