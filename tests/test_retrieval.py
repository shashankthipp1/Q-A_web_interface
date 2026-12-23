import unittest

from app.retrieval import chunk_pages, extract, extractive_answer, retrieve


class RetrievalTests(unittest.TestCase):
    def test_relevant_passage_and_citation(self):
        chunks = chunk_pages(["Alder launches on October 15.", "The warehouse closes on Friday."])
        passages = retrieve("When does Alder launch?", chunks)
        self.assertEqual(passages[0]["page"], 1)
        self.assertIn("October 15", extractive_answer("When does Alder launch?", passages))
        self.assertIn("[1]", extractive_answer("When does Alder launch?", passages))

    def test_empty_results(self):
        self.assertEqual(retrieve("orchid", chunk_pages(["Alder launches Monday."])), [])
        self.assertIn("couldn't find", extractive_answer("orchid", []))

    def test_chunking_and_text_extraction(self):
        self.assertEqual(extract(b"Hello world", "notes.txt"), ["Hello world"])
        chunks = chunk_pages([" ".join(str(i) for i in range(300))])
        self.assertEqual(len(chunks), 2)
        self.assertEqual(chunks[0]["page"], 1)


if __name__ == "__main__":
    unittest.main()
