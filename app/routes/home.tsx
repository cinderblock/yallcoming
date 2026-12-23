import { Text, Title } from '@mantine/core';

export const meta = () => [{ title: 'Y’all Coming' }];

export default function Home() {
  return (
    <>
      <Title order={1}>Y’all coming?</Title>
      <Text mt="sm">Got an invite? Open the link your host sent you.</Text>
    </>
  );
}
